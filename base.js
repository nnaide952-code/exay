(function () {
  "use strict";

  const DB = window.RubUpDB || null;
  const I18N = window.RubUpI18n || null;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const pad2 = (n) => String(n).padStart(2, "0");
  function t(key, vars) { return I18N ? I18N.t(key, vars) : key; }

  const FALLBACK_IDENTITY = {
    id: "demo-user", tgId: null, name: "藍色的", handle: "@truebarp",
    username: "truebarp", avatar: "assets/avatar.svg", demo: true
  };
  const identity = DB ? DB.getIdentity() : Object.assign({}, FALLBACK_IDENTITY);

  const STATUS = {
    pending_participant: { labelKey: "status.pending_participant", color: "var(--pill-neutral)", icon: "clock" },
    awaiting_payment: { labelKey: "status.awaiting_payment", color: "var(--pill-neutral)", icon: "clock" },
    payment_confirmed: { labelKey: "status.payment_confirmed", color: "var(--green)", icon: "check" },
    awaiting_receipt: { labelKey: "status.awaiting_receipt", color: "var(--pill-neutral)", icon: "clock" },
    completed: { labelKey: "status.completed", color: "var(--green)", icon: "check" },
    cancelled: { labelKey: "status.cancelled", color: "var(--danger)", icon: "x" },
    disputed: { labelKey: "status.disputed", color: "var(--danger)", icon: "warning" }
  };
  Object.values(STATUS).forEach((item) => {
    Object.defineProperty(item, "label", { get() { return t(item.labelKey); }, enumerable: true });
  });

  const CURRENCIES = {
    stars: { labelKey: "cur.stars.label", wordKey: "cur.stars.word", text: "⭐", icon: "star", glow: "glow-star", png: "assets/stars.png" },
    gram: { labelKey: "cur.gram.label", wordKey: "cur.gram.word", text: "GRAM", icon: "gram", glow: "glow-gram", png: "assets/gram.png" },
    card: { labelKey: "cur.card.label", wordKey: "cur.card.word", text: "₽", icon: "card", glow: "glow-card", png: "assets/card.png" }
  };
  Object.values(CURRENCIES).forEach((item) => {
    Object.defineProperty(item, "label", { get() { return t(item.labelKey); }, enumerable: true });
    Object.defineProperty(item, "word", { get() { return t(item.wordKey); }, enumerable: true });
  });

  const CARD_CURRENCIES = [
    { code: "RUB", nameKey: "cardName.RUB", glyph: "₽", cls: "rub" },
    { code: "KZT", nameKey: "cardName.KZT", glyph: "₸", cls: "kzt" },
    { code: "UAH", nameKey: "cardName.UAH", glyph: "₴", cls: "uah" },
    { code: "BYN", nameKey: "cardName.BYN", glyph: "Br", cls: "byn" },
    { code: "AZN", nameKey: "cardName.AZN", glyph: "₼", cls: "azn" },
    { code: "AMD", nameKey: "cardName.AMD", glyph: "֏", cls: "amd" },
    { code: "EUR", nameKey: "cardName.EUR", glyph: "€", cls: "eur" },
    { code: "UZS", nameKey: "cardName.UZS", glyph: "S", cls: "uzs" }
  ];
  CARD_CURRENCIES.forEach((c) => {
    Object.defineProperty(c, "name", { get() { return t(c.nameKey); }, enumerable: true });
  });
  const CARD_BY_CODE = {};
  CARD_CURRENCIES.forEach((c) => { CARD_BY_CODE[c.code] = c; });

  const GIFTS = [
    { id: "pepe555", slug: "PlushPepe-555", title: "PlushPepe #555", link: "https://t.me/nft/PlushPepe-555", amount: 100, currency: "stars", note: "Plush Pepe · Stars" },
    { id: "pepe777", slug: "PlushPepe-777", title: "PlushPepe #777", link: "https://t.me/nft/PlushPepe-777", amount: 250, currency: "stars", note: "Plush Pepe · Stars" },
    { id: "pepe239", slug: "PlushPepe-239", title: "PlushPepe #239", link: "https://t.me/nft/PlushPepe-239", amount: 150, currency: "stars", note: "Plush Pepe · Stars" },
    { id: "rose1", slug: "EternalRose-1", title: "EternalRose #1", link: "https://t.me/nft/EternalRose-1", amount: 50, currency: "gram", note: "Eternal Rose · GRAM" },
    { id: "bunny1", slug: "JellyBunny-1", title: "JellyBunny #1", link: "https://t.me/nft/JellyBunny-1", amount: 40, currency: "stars", note: "Jelly Bunny · Stars" },
    { id: "bear1", slug: "ToyBear-1", title: "ToyBear #1", link: "https://t.me/nft/ToyBear-1", amount: 75, currency: "gram", note: "Toy Bear · GRAM" }
  ].map((g) => Object.assign({}, g, { art: nftImage(g.slug), image: nftImage(g.slug), tone: "nft" }));

  function nftImage(slug, size) {
    return `https://nft.fragment.com/gift/${slug}.${size || "medium"}.jpg`;
  }

  function freshState() {
    if (!DB) return fallbackState();
    return DB.resetUser(identity);
  }
  function fallbackState() {
    const base = {
      id: identity.id, profile: { name: identity.name, handle: identity.handle, avatar: identity.avatar },
      theme: "dark", lang: "ru", activeCurrency: "stars",
      balance: { stars: 100, gram: 0, cards: zeroCards() },
      reqs: { star: "@uraganhokae", gram: "", card: "", phone: "" },
      stats: {}, deals: [], withdrawals: []
    };
    if (DB) return DB.seedUser(identity);
    return base;
  }
  function zeroCards() {
    const cards = {};
    CARD_CURRENCIES.forEach((c) => { cards[c.code] = 0; });
    return cards;
  }
  function loadState() {
    if (DB) return DB.openUser(identity);
    return fallbackState();
  }

  let state = loadState();
  let activeView = "home";
  let toastTimer = null;
  let tg = null;
  let currencyPopOpen = false;
  let langPopOpen = false;
  let languageReady = false;

  function saveState() {
    if (DB) DB.saveUser(state, identity);
    else { try { localStorage.setItem("rubup_miniapp_v2", JSON.stringify(state)); } catch (err) { /* no-op */ } }
  }

  /* ---------- formatting ---------- */
  function roundMoney(value) {
    const n = Number(value);
    if (!isFinite(n)) return 0;
    return Math.round((n + Number.EPSILON) * 100) / 100;
  }
  function fmt(value) {
    const v = roundMoney(value);
    if (Number.isInteger(v)) return String(v);
    return String(v).replace(".", ",").replace(/(,\d*?)0+$/, "$1").replace(/,$/, "");
  }
  function parseAmount(value) {
    const cleaned = String(value == null ? "" : value).replace(/\s+/g, "").replace(",", ".");
    if (!/^\d+(\.\d+)?$/.test(cleaned)) return NaN;
    return Number(cleaned);
  }
  function sanitizeAmount(raw) {
    let value = String(raw == null ? "" : raw).replace(/[^\d.,]/g, "").replace(/,/g, ".");
    const dot = value.indexOf(".");
    if (dot !== -1) value = value.slice(0, dot + 1) + value.slice(dot + 1).replace(/\./g, "");
    if (value.startsWith(".")) value = "0" + value;
    const parts = value.split(".");
    if (parts.length > 1) value = parts[0].slice(0, 9) + "." + parts[1].slice(0, 2);
    else value = value.slice(0, 9);
    return value;
  }
  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }
  function ico(name, cls = "") {
    return `<svg class="ico ${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  }

  /* ---------- icons: PNG-ассеты с фолбэком на SVG ---------- */
  // Один раз проверяем наличие PNG (assets/stars.png и т.д.):
  // есть — рисуем PNG, нет — молча остаёмся на SVG (без ошибок в консоли).
  // В наборе приложения есть gram.png; stars.png и card.png не поставляются,
  // поэтому не запрашиваем отсутствующие файлы и не засоряем консоль ошибками.
  const PNG_STATE = { stars: "fail", gram: "unknown", card: "fail" };
  function probeCurrencyPng(key) {
    if (PNG_STATE[key] !== "unknown") return;
    PNG_STATE[key] = "pending";
    try {
      const img = new Image();
      img.onload = function () {
        PNG_STATE[key] = "ok";
        refreshCurrencyAssets();
      };
      img.onerror = function () { PNG_STATE[key] = "fail"; };
      img.src = CURRENCIES[key].png;
    } catch (err) { PNG_STATE[key] = "fail"; }
  }
  function refreshCurrencyAssets() {
    hydrateCurrencyIcons();
    updateBalanceUI();
    renderHome();
    if (currencyPopOpen) renderCurrencyPop();
    if (window.RubUp) {
      if (typeof window.RubUp.refreshRequisitesIcons === "function") window.RubUp.refreshRequisitesIcons();
      if (window.RubUp.currentDealId && typeof window.RubUp.renderDeal === "function") window.RubUp.renderDeal();
      if (typeof window.RubUp.renderWithdrawSheet === "function" && $("#sheetWithdraw.is-open")) window.RubUp.renderWithdrawSheet();
    }
  }
  function currencyIcon(currency, size = "s16") {
    const key = currency === "gram" ? "gram" : currency === "card" ? "card" : "stars";
    const cfg = CURRENCIES[key];
    if (PNG_STATE[key] === "unknown" || PNG_STATE[key] === "pending") probeCurrencyPng(key);
    const svg = `<svg class="ico ${size} ${cfg.glow}" aria-hidden="true"><use href="#i-${cfg.icon}"></use></svg>`;
    if (PNG_STATE[key] === "ok") {
      return `<span class="cur-asset ${size}" aria-hidden="true">` +
        `<svg class="ico ${size} ${cfg.glow}" style="display:none" aria-hidden="true"><use href="#i-${cfg.icon}"></use></svg>` +
        `<img src="${cfg.png}" alt="" onerror="this.style.display='none';this.previousElementSibling.style.display=''">` +
        `</span>`;
    }
    return `<span class="cur-asset ${size}" aria-hidden="true">${svg}</span>`;
  }
  function cardBadge(code, extra = "") {
    const c = CARD_BY_CODE[code];
    if (!c) return "";
    return `<span class="cur-badge cur-${c.cls} ${extra}" aria-hidden="true">${c.glyph}</span>`;
  }
  function hydrateCurrencyIcons(root = document) {
    $$("[data-currency-icon]", root).forEach((el) => {
      el.innerHTML = currencyIcon(el.dataset.currencyIcon, el.dataset.size || "s20");
    });
  }
  function giftArtHtml(g) {
    const src = (g && (g.image || g.art)) || "";
    const fallback = `<span class="gift-fallback" aria-hidden="true">🎁</span>`;
    if (!src) return fallback;
    return `${fallback}<img class="gift-img" src="${escapeHtml(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none'">`;
  }
  function moneyHtml(amount, currency, size = "s18") {
    const key = currency === "gram" ? "gram" : currency === "card" ? "card" : "stars";
    const gramSizes = { s15: "s22", s16: "s22", s17: "s24", s18: "s24", s20: "s26", s22: "s28", s26: "s32" };
    const iconSize = key === "gram" ? (gramSizes[size] || "s26") : size;
    return `<span class="money">${fmt(amount)}${currencyIcon(key, iconSize)}</span>`;
  }
  function moneyText(amount, currency) {
    const cfg = CURRENCIES[currency] || CURRENCIES.stars;
    return `${fmt(amount)} ${cfg.text}`;
  }

  /* ---------- баланс и активная валюта ---------- */
  function activeCurrency() {
    const code = state.activeCurrency || "stars";
    if (code === "stars" || code === "gram" || CARD_BY_CODE[code]) return code;
    return "stars";
  }
  function balanceFor(code) {
    if (code === "stars") return Number(state.balance.stars) || 0;
    if (code === "gram") return Number(state.balance.gram) || 0;
    return Number((state.balance.cards && state.balance.cards[code]) || 0);
  }
  function currencyMeta(code) {
    if (code === "gram") return { code: "gram", name: "GRAM", iconHtml: currencyIcon("gram", "s32") };
    if (code === "stars" || !CARD_BY_CODE[code]) return { code: "stars", name: t("cur.stars.label"), iconHtml: currencyIcon("stars", "s20") };
    const c = CARD_BY_CODE[code];
    return { code: c.code, name: c.name, iconHtml: cardBadge(c.code, "s21") };
  }

  /* ---------- палитра "Валюта" под чипом баланса ---------- */
  function renderCurrencyPop() {
    const pop = $("#currencyPop");
    if (!pop) return;
    const active = activeCurrency();
    const simpleRow = (code, name, iconHtml) => `
      <button class="cur-row${active === code ? " is-active" : ""}" type="button" role="radio" aria-checked="${active === code ? "true" : "false"}" data-currency="${code}">
        <span class="cur-row-ico">${iconHtml}</span>
        <span class="cur-row-name">${escapeHtml(name)}</span>
        <span class="cur-row-value">${fmt(balanceFor(code))}</span>
        <span class="cur-radio" aria-hidden="true"></span>
      </button>`;
    const cardRows = CARD_CURRENCIES.map((c) => `
      <button class="cur-row cur-row-card${active === c.code ? " is-active" : ""}" type="button" role="radio" aria-checked="${active === c.code ? "true" : "false"}" data-currency="${c.code}">
        <span class="cur-row-ico">${cardBadge(c.code, "s34")}</span>
        <span class="cur-row-meta">
          <span class="cur-row-name">${escapeHtml(c.name)}</span>
          <span class="cur-row-code">${c.code}</span>
        </span>
        <span class="cur-row-value">${fmt(balanceFor(c.code))}</span>
        <span class="cur-radio" aria-hidden="true"></span>
      </button>`).join("");
    pop.setAttribute("aria-label", t("pop.title"));
    pop.innerHTML = `
      <div class="cur-pop-title">${t("pop.title")}</div>
      <div class="cur-list" role="radiogroup" aria-label="${escapeHtml(t("pop.listAria"))}">
        ${simpleRow("stars", t("cur.stars.label"), currencyIcon("stars", "s34"))}
        ${simpleRow("gram", "GRAM", currencyIcon("gram", "s42"))}
        <div class="cur-section">${t("pop.cards")}</div>
        ${cardRows}
      </div>`;
  }
  function toggleCurrencyPop(force) {
    const next = typeof force === "boolean" ? force : !currencyPopOpen;
    if (next) closeLangPop();
    currencyPopOpen = next;
    const pop = $("#currencyPop");
    const chip = $("#balanceChip");
    if (pop) {
      if (next) renderCurrencyPop();
      pop.classList.toggle("is-open", next);
      pop.setAttribute("aria-hidden", next ? "false" : "true");
    }
    if (chip) {
      chip.setAttribute("aria-expanded", next ? "true" : "false");
      chip.classList.toggle("is-open", next);
    }
  }
  function closeCurrencyPop() {
    if (currencyPopOpen) toggleCurrencyPop(false);
  }
  function setActiveCurrency(code) {
    if (code !== "stars" && code !== "gram" && !CARD_BY_CODE[code]) return;
    state.activeCurrency = code;
    saveState();
    updateBalanceUI();
    toggleCurrencyPop(false);
    const meta = currencyMeta(code);
    toast(t("toast.currency", { name: meta.name }));
  }

  /* ---------- выбор языка (RU / EN / 中文) ---------- */
  function renderLangPop() {
    const pop = $("#langPop");
    if (!pop) return;
    const current = I18N ? I18N.getLang() : "ru";
    const list = I18N ? I18N.LANGS : [{ code: "ru", short: "RU", name: "Русский" }];
    pop.setAttribute("aria-label", t("lang.title"));
    pop.innerHTML = `
      <div class="lang-title">${escapeHtml(t("lang.title"))}</div>
      <div class="lang-list" role="radiogroup" aria-label="${escapeHtml(t("lang.title"))}">
        ${list.map((l) => `
          <button class="lang-row${l.code === current ? " is-active" : ""}" type="button" role="radio" aria-checked="${l.code === current ? "true" : "false"}" data-lang="${l.code}" aria-label="${escapeHtml(t("lang.option.aria", { lang: l.name }))}">
            <span class="lang-code">${l.short}</span>
            <span class="lang-name">${escapeHtml(l.name)}</span>
            <svg class="ico s18 lang-check" aria-hidden="true"><use href="#i-check"></use></svg>
          </button>`).join("")}
      </div>`;
  }
  function toggleLangPop(force) {
    const next = typeof force === "boolean" ? force : !langPopOpen;
    if (next) closeCurrencyPop();
    langPopOpen = next;
    const pop = $("#langPop");
    const btn = $("#langBtn");
    if (pop) {
      if (next) renderLangPop();
      pop.classList.toggle("is-open", next);
      pop.setAttribute("aria-hidden", next ? "false" : "true");
    }
    if (btn) {
      btn.setAttribute("aria-expanded", next ? "true" : "false");
      btn.classList.toggle("is-open", next);
    }
  }
  function closeLangPop() {
    if (langPopOpen) toggleLangPop(false);
  }
  function applyLanguage() {
    const code = I18N ? I18N.normalize(state.lang) : "ru";
    if (I18N) I18N.setLang(code);
    state.lang = code;
    document.documentElement.setAttribute("lang", code === "zh" ? "zh-CN" : code);
    if (I18N) I18N.apply(document);
    document.title = t("meta.title");
    const desc = document.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute("content", t("meta.desc"));
    const meta = I18N ? I18N.langMeta(code) : { short: "RU", name: "Русский" };
    const short = $("#langShort");
    if (short) short.textContent = meta.short;
    const langBtn = $("#langBtn");
    if (langBtn) langBtn.setAttribute("aria-label", t("lang.aria", { lang: meta.name }));
  }
  function refreshLanguage() {
    applyLanguage();
    updateProfileUI();
    updateBalanceUI();
    updateRequisitesUI();
    renderHome();
    if (window.RubUp) {
      if (window.RubUp.currentDealId && typeof window.RubUp.renderDeal === "function") window.RubUp.renderDeal();
      if (typeof window.RubUp.renderWithdrawSheet === "function" && $("#sheetWithdraw.is-open")) window.RubUp.renderWithdrawSheet();
      if (typeof window.RubUp.renderGiftList === "function" && $("#sheetGifts.is-open")) window.RubUp.renderGiftList();
      if (typeof window.RubUp.renderChosenGift === "function") window.RubUp.renderChosenGift();
    }
    if (currencyPopOpen) renderCurrencyPop();
    if (langPopOpen) renderLangPop();
  }
  function setLanguage(code) {
    const next = I18N ? I18N.normalize(code) : "ru";
    const changed = next !== (I18N ? I18N.getLang() : "ru");
    state.lang = next;
    saveState();
    toggleLangPop(false);
    refreshLanguage();
    if (changed) toast(t("lang.changed", { lang: I18N.langMeta(next).name }));
  }

  /* ---------- NFT-подарки: slug, картинка, название ---------- */
  function parseNftRef(input) {
    const raw = String(input == null ? "" : input).trim();
    if (!raw) return null;
    let m = raw.match(/t\.me\/nft\/([A-Za-z0-9_]+)-(\d+)/i);
    if (!m) m = raw.match(/^([A-Za-z0-9_]+)\s*[#-]?\s*(\d+)$/);
    if (!m) m = raw.match(/^([A-Za-z0-9_]+)[-_](\d+)$/);
    if (!m) return null;
    const collection = m[1];
    const number = m[2];
    const slug = `${collection}-${number}`;
    return {
      slug: slug,
      collection: collection,
      number: number,
      title: `${collection} #${number}`,
      link: `https://t.me/nft/${slug}`,
      image: nftImage(slug),
      art: nftImage(slug),
      lottie: `https://nft.fragment.com/gift/${slug}.lottie.json`,
      tone: "nft"
    };
  }
  function prettyName(raw) {
    return String(raw || "")
      .replace(/[-_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
      .replace(/\bNft\b/g, "NFT");
  }
  function giftFromCatalog(link) {
    const raw = String(link || "").trim();
    if (!raw) return null;
    const nft = parseNftRef(raw);
    const low = raw.toLowerCase().replace(/\/+$/, "");
    return GIFTS.find((g) => {
      if (nft && g.slug.toLowerCase() === nft.slug.toLowerCase()) return true;
      const gl = g.link.toLowerCase();
      return low === gl || low === gl.replace(/^https?:\/\//, "");
    }) || null;
  }
  function deriveGiftInfo(link) {
    const raw = String(link || "").trim();
    const fromCatalog = giftFromCatalog(raw);
    if (fromCatalog) {
      return { title: fromCatalog.title, slug: fromCatalog.slug, image: fromCatalog.image, art: fromCatalog.image, tone: "nft" };
    }
    const nft = parseNftRef(raw);
    if (nft) {
      return { title: nft.title, slug: nft.slug, image: nft.image, art: nft.image, tone: "nft", link: nft.link };
    }
    // Не NFT-ссылка: пробуем собрать осмысленное название из пути
    let path = raw;
    try {
      if (/^https?:\/\//i.test(raw)) path = new URL(raw).pathname;
      else path = raw.split(/[?#]/)[0];
    } catch (err) { path = raw.split(/[?#]/)[0]; }
    const parts = path.split("/").filter(Boolean);
    let candidate = parts.length ? parts[parts.length - 1] : raw;
    try { candidate = decodeURIComponent(candidate); } catch (err) { /* no-op */ }
    candidate = candidate.replace(/[?#].*$/, "");
    let title = "";
    const reference = candidate.match(/^([A-Za-z][A-Za-z0-9_]*?)[-_](\d+)$/);
    if (reference) title = `${reference[1]} #${reference[2]}`;
    else if (/^\d+$/.test(candidate) && parts.length > 1) title = `${prettyName(parts[parts.length - 2])} #${candidate}`;
    else if (candidate) title = prettyName(candidate);
    else title = prettyName(raw.replace(/^https?:\/\//i, "").replace(/^t\.me\//i, ""));
    if (title.length > 46) title = title.slice(0, 45).trim() + "…";
    return { title: title || t("gift.defaultTitle"), slug: "", image: "", art: "", tone: "fallback" };
  }

  /* ---------- даты, коды ---------- */
  function dayStart(ts) {
    const d = new Date(ts);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  }
  function formatDealDate(ts) {
    const d = new Date(ts);
    const diff = Math.round((dayStart(Date.now()) - dayStart(ts)) / 86400000);
    const time = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    if (diff === 0) return t("date.today", { time: time });
    if (diff === 1) return t("date.yesterday", { time: time });
    return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}, ${time}`;
  }
  function generateCode(len = 8) {
    const chars = "0123456789abcdef";
    let out = "";
    try {
      const arr = new Uint8Array(len);
      (window.crypto || window.msCrypto).getRandomValues(arr);
      for (let i = 0; i < len; i++) out += chars[arr[i] % chars.length];
    } catch (err) {
      for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }
  function uniqueCode() {
    let code = generateCode(8);
    let tries = 0;
    while (state.deals.some((d) => String(d.code).toLowerCase() === code) && tries < 30) {
      code = generateCode(8);
      tries++;
    }
    return code;
  }
  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  }

  /* ---------- toast ---------- */
  function toast(message) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => el.classList.remove("is-visible"), 2400);
  }

  /* ---------- theme ---------- */
  function applyTheme() {
    const light = state.theme === "light";
    document.documentElement.setAttribute("data-theme", light ? "light" : "dark");
    const meta = $("#themeColor");
    if (meta) meta.setAttribute("content", light ? "#eef3ff" : "#17213c");
    try {
      if (tg && typeof tg.isVersionAtLeast === "function" && tg.isVersionAtLeast("6.1")) {
        tg.setHeaderColor && tg.setHeaderColor(light ? "#eef3ff" : "#17213c");
        tg.setBackgroundColor && tg.setBackgroundColor(light ? "#e9effb" : "#0f162b");
      }
    } catch (err) { /* no-op */ }
  }

  /* ---------- telegram ---------- */
  function initTelegram() {
    try {
      tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
      if (!tg || !tg.platform || tg.platform === "unknown") { tg = null; return; }
      const can = (v) => typeof tg.isVersionAtLeast === "function" && tg.isVersionAtLeast(v);
      tg.ready && tg.ready();
      tg.expand && tg.expand();
      if (can("6.1") && tg.BackButton && tg.BackButton.onClick) {
        tg.BackButton.onClick(() => {
          if (currencyPopOpen) closeCurrencyPop();
          else if (sheetStack.length) closeSheet();
          else if (activeView === "deal") showView("home");
        });
      }
      if (can("7.7") && tg.disableVerticalSwipes) { try { tg.disableVerticalSwipes(); } catch (err) { /* no-op */ } }
    } catch (err) { tg = null; }
  }
  function updateTelegramBackButton() {
    if (!tg || !tg.BackButton) return;
    try {
      if (typeof tg.isVersionAtLeast !== "function" || !tg.isVersionAtLeast("6.1")) return;
      if (sheetStack.length > 0 || activeView === "deal") tg.BackButton.show();
      else tg.BackButton.hide();
    } catch (err) { /* no-op */ }
  }

  /* ---------- background: stars + slowly falling snow ---------- */
  let starRaf = 0;
  let snowField = null;
  const skyCanvas = document.createElement("canvas");
  function reducedMotion() {
    try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (err) { return false; }
  }
  function buildStaticSky(w, h, dpr) {
    skyCanvas.width = Math.max(1, Math.round(w * dpr));
    skyCanvas.height = Math.max(1, Math.round(h * dpr));
    const ctx = skyCanvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    let seed = 987654321;
    const rnd = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; };
    const count = Math.round((w * h) / 8600);
    for (let i = 0; i < count; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const r = 0.45 + rnd() * 1.25;
      const a = 0.12 + rnd() * 0.36;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(212,225,255,${a.toFixed(3)})`;
      ctx.fill();
      if (i % 9 === 0) drawSparkle(ctx, x + 6, y + 5, 2.4 + rnd() * 2.4, 0.22 + rnd() * 0.24);
    }
  }
  function drawSparkle(ctx, x, y, s, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = `rgba(224,236,255,${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.quadraticCurveTo(s * 0.18, -s * 0.18, s, 0);
    ctx.quadraticCurveTo(s * 0.18, s * 0.18, 0, s);
    ctx.quadraticCurveTo(-s * 0.18, s * 0.18, -s, 0);
    ctx.quadraticCurveTo(-s * 0.18, -s * 0.18, 0, -s);
    ctx.fill();
    ctx.restore();
  }
  function makeFlake(rnd, w, h, initial) {
    const depth = rnd();
    return {
      x: rnd() * (w + 40) - 20,
      y: initial ? rnd() * h : -6 - rnd() * 28,
      r: 0.65 + depth * depth * 2.45,
      vy: 7 + depth * 23 + rnd() * 7,
      drift: (rnd() - 0.5) * (5 + depth * 9),
      sway: 5 + rnd() * (10 + depth * 14),
      phase: rnd() * Math.PI * 2,
      freq: 0.35 + rnd() * 0.75,
      alpha: 0.26 + depth * 0.5 + rnd() * 0.12
    };
  }
  function drawFlake(ctx, f, time) {
    const x = f.x + Math.sin(time * f.freq + f.phase) * f.sway;
    const y = f.y;
    if (f.r > 1.9) {
      const halo = ctx.createRadialGradient(x, y, 0, x, y, f.r * 2.6);
      halo.addColorStop(0, `rgba(226,238,255,${(f.alpha * 0.4).toFixed(3)})`);
      halo.addColorStop(1, "rgba(226,238,255,0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, f.r * 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(x, y, f.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(240,246,255,${f.alpha.toFixed(3)})`;
    ctx.fill();
  }
  function snowFrame(now) {
    const sf = snowField;
    if (!sf) return;
    const ctx = sf.ctx;
    const dt = Math.min(0.05, Math.max(0.001, (now - sf.last) / 1000));
    sf.last = now;
    sf.time += dt;
    ctx.setTransform(sf.dpr, 0, 0, sf.dpr, 0, 0);
    ctx.clearRect(0, 0, sf.w, sf.h);
    ctx.drawImage(skyCanvas, 0, 0, sf.w, sf.h);
    for (let i = 0; i < sf.flakes.length; i++) {
      const f = sf.flakes[i];
      f.y += f.vy * dt;
      f.x += f.drift * dt;
      if (f.y - f.r > sf.h + 8) {
        const nf = makeFlake(sf.rnd, sf.w, sf.h, false);
        nf.y = -6 - sf.rnd() * 26;
        sf.flakes[i] = nf;
        continue;
      }
      if (f.x < -26) f.x += sf.w + 52;
      else if (f.x > sf.w + 26) f.x -= sf.w + 52;
      drawFlake(ctx, f, sf.time);
    }
    if (document.hidden || reducedMotion()) return;
    starRaf = window.requestAnimationFrame(snowFrame);
  }
  function initStarfield() {
    const canvas = $("#starfield");
    if (!canvas) return;
    window.cancelAnimationFrame(starRaf);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.min(window.innerWidth || 390, 430);
    const h = window.innerHeight || 844;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    buildStaticSky(w, h, dpr);
    let seed = 20251229;
    const rnd = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; };
    const count = Math.max(26, Math.min(60, Math.round((w * h) / 7000)));
    const flakes = [];
    for (let i = 0; i < count; i++) flakes.push(makeFlake(rnd, w, h, true));
    snowField = { w, h, dpr, ctx, flakes, rnd, time: 0, last: 0 };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(skyCanvas, 0, 0, w, h);
    // статичный кадр виден сразу (и остаётся при prefers-reduced-motion)
    for (let i = 0; i < flakes.length; i++) drawFlake(ctx, flakes[i], 0.6 + i * 0.37);
    if (reducedMotion() || document.hidden) return;
    snowField.last = performance.now();
    starRaf = window.requestAnimationFrame(snowFrame);
  }
  function resumeSnow() {
    if (!snowField || document.hidden || reducedMotion()) return;
    window.cancelAnimationFrame(starRaf);
    snowField.last = performance.now();
    starRaf = window.requestAnimationFrame(snowFrame);
  }
  function scheduleStarfield() {
    window.cancelAnimationFrame(starRaf);
    starRaf = window.requestAnimationFrame(initStarfield);
  }
  document.addEventListener("visibilitychange", resumeSnow);
  try {
    const motionMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionMq.addEventListener) motionMq.addEventListener("change", scheduleStarfield);
  } catch (err) { /* no-op */ }

  /* ---------- views & tabs ---------- */
  const VIEW_IDS = { home: "view-home", deal: "view-deal", wallet: "view-wallet", profile: "view-profile" };
  const VIEW_ORDER = { home: 0, deal: 0, wallet: 1, profile: 2 };
  let viewLeaveTimer = 0;

  function moveTabIndicator(name) {
    const ind = $("#tabInd");
    if (!ind) return;
    const idx = VIEW_ORDER[name] != null ? VIEW_ORDER[name] : 0;
    ind.style.transform = `translate3d(${idx * 100}%, 0, 0)`;
  }
  function finishLeavingViews() {
    $$(".view.is-leaving").forEach((el) => {
      el.hidden = true;
      el.classList.remove("is-leaving", "to-left", "to-right");
    });
    window.clearTimeout(viewLeaveTimer);
  }
  function showView(name) {
    if (!VIEW_IDS[name]) name = "home";
    closeCurrencyPop();
    closeLangPop();
    const targetId = VIEW_IDS[name];
    if (activeView === name) {
      window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
      return;
    }
    const prevIndex = VIEW_ORDER[activeView] != null ? VIEW_ORDER[activeView] : 0;
    const nextIndex = VIEW_ORDER[name] != null ? VIEW_ORDER[name] : 0;
    const dir = nextIndex >= prevIndex ? 1 : -1;
    const prevEl = activeView ? document.getElementById(VIEW_IDS[activeView]) : null;
    const view = document.getElementById(targetId);
    finishLeavingViews();
    if (prevEl && prevEl !== view && !prevEl.hidden) {
      prevEl.classList.remove("is-entering");
      prevEl.classList.add("is-leaving", dir > 0 ? "to-left" : "to-right");
      viewLeaveTimer = window.setTimeout(() => {
        prevEl.hidden = true;
        prevEl.classList.remove("is-leaving", "to-left", "to-right");
      }, 240);
    }
    Object.values(VIEW_IDS).forEach((id) => {
      if (id === targetId || (prevEl && id === prevEl.id)) return;
      const el = document.getElementById(id);
      if (el) el.hidden = true;
    });
    if (view) {
      view.hidden = false;
      view.classList.remove("is-entering", "from-left", "from-right", "is-leaving", "to-left", "to-right");
      void view.offsetWidth;
      view.classList.add("is-entering", dir > 0 ? "from-right" : "from-left");
    }
    $$(".tab").forEach((tab) => {
      const tabName = tab.dataset.tab;
      const on = name === "deal" ? tabName === "home" : tabName === name;
      tab.classList.toggle("is-active", on);
      if (on) tab.setAttribute("aria-current", "page");
      else tab.removeAttribute("aria-current");
    });
    activeView = name;
    moveTabIndicator(name);
    window.scrollTo(0, 0);
    updateTelegramBackButton();
  }

  /* ---------- sheets ---------- */
  const sheetStack = [];
  let confirmCallback = null;

  function showScrim() {
    const scrim = $("#scrim");
    if (!scrim) return;
    scrim.classList.add("is-open");
    scrim.setAttribute("aria-hidden", "false");
    document.body.classList.add("sheet-open");
  }
  function hideScrim() {
    const scrim = $("#scrim");
    if (!scrim) return;
    scrim.classList.remove("is-open");
    scrim.setAttribute("aria-hidden", "true");
    document.body.classList.remove("sheet-open");
  }
  function hideSheetEl(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove("is-open");
    el.setAttribute("aria-hidden", "true");
  }
  function openSheet(id, opts = {}) {
    closeCurrencyPop();
    if (!opts.stacked && sheetStack.length) closeAllSheets();
    const el = document.getElementById(id);
    if (!el) return;
    if (!sheetStack.includes(id)) sheetStack.push(id);
    showScrim();
    el.classList.add("is-open");
    el.setAttribute("aria-hidden", "false");
    updateTelegramBackButton();
    if (opts.focus) {
      window.setTimeout(() => {
        const focusEl = document.getElementById(opts.focus);
        if (focusEl && el.classList.contains("is-open")) {
          try { focusEl.focus({ preventScroll: true }); } catch (err) { focusEl.focus(); }
        }
      }, 340);
    }
  }
  function closeSheet() {
    const id = sheetStack.pop();
    if (!id) return;
    hideSheetEl(id);
    if (id === "sheetConfirm") confirmCallback = null;
    if (!sheetStack.length) hideScrim();
    updateTelegramBackButton();
  }
  function closeAllSheets() {
    const ids = sheetStack.splice(0).reverse();
    ids.forEach(hideSheetEl);
    confirmCallback = null;
    hideScrim();
    updateTelegramBackButton();
  }
  function confirmAction(options) {
    const opts = options || {};
    confirmCallback = typeof opts.onConfirm === "function" ? opts.onConfirm : null;
    const title = $("#confirmTitle");
    const text = $("#confirmText");
    const ok = $("#confirmOk");
    const cancel = $("#confirmCancel");
    if (title) title.textContent = opts.title || t("confirm.defaultTitle");
    if (text) text.textContent = opts.text || "";
    if (ok) {
      ok.textContent = opts.confirmText || t("confirm.defaultOk");
      ok.classList.toggle("is-danger", !!opts.danger);
    }
    if (cancel) cancel.textContent = opts.cancelText || t("confirm.defaultCancel");
    openSheet("sheetConfirm", { stacked: sheetStack.length > 0, focus: "confirmOk" });
  }

  /* ---------- clipboard ---------- */
  async function copyText(text, message) {
    let ok = false;
    const value = String(text == null ? "" : text);
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
        ok = true;
      }
    } catch (err) { ok = false; }
    if (!ok) {
      const ta = document.createElement("textarea");
      ta.value = value;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;top:0;left:-9999px;opacity:0;";
      document.body.appendChild(ta);
      try {
        ta.select();
        ta.setSelectionRange(0, value.length);
        ok = document.execCommand("copy");
      } catch (err) { ok = false; }
      ta.remove();
    }
    toast(ok ? (message || t("copy.default", { value: value })) : t("copy.failed"));
    return ok;
  }
  async function pasteIntoInput(inputId) {
    const input = document.getElementById(inputId);
    if (!input) return;
    try {
      if (!navigator.clipboard || !navigator.clipboard.readText) throw new Error("unsupported");
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) { toast(t("paste.empty")); input.focus(); return; }
      input.value = text.trim();
      input.dispatchEvent(new Event("input", { bubbles: true }));
      toast(t("paste.done"));
    } catch (err) {
      toast(t("paste.failed"));
      try { input.focus(); } catch (e) { /* no-op */ }
    }
  }

  /* ---------- rendering: shared ---------- */
  function updateBalanceUI() {
    const code = activeCurrency();
    const meta = currencyMeta(code);
    const value = fmt(balanceFor(code));
    const stars = fmt(state.balance.stars);
    const gram = fmt(state.balance.gram);
    const header = $("#headerBalance");
    if (header) header.textContent = value;
    const chipIcon = $("#chipIcon");
    if (chipIcon) chipIcon.innerHTML = meta.iconHtml;
    const chip = $("#balanceChip");
    if (chip) {
      chip.setAttribute("aria-label", t("chip.aria", { name: meta.name, value: value }));
      chip.setAttribute("aria-expanded", currencyPopOpen ? "true" : "false");
    }
    const walletStars = $("#walletStars");
    if (walletStars) walletStars.textContent = stars;
    const walletGram = $("#walletGram");
    if (walletGram) walletGram.textContent = gram;
    const profileBalance = $("#profileBalance");
    if (profileBalance) profileBalance.textContent = stars;
    if (currencyPopOpen) renderCurrencyPop();
  }
  function updateProfileUI() {
    const p = state.profile || {};
    const nameEl = $("#profileName");
    if (nameEl) nameEl.textContent = p.name || "";
    const handleEl = $("#profileHandle");
    if (handleEl) handleEl.textContent = p.handle || "";
    const src = p.avatar || "assets/avatar.svg";
    ["#headerAvatar", "#profileAvatar"].forEach((sel) => {
      const img = $(sel);
      if (img && img.getAttribute("src") !== src) img.setAttribute("src", src);
    });
    const avatarBtn = $("#avatarBtn");
    if (avatarBtn) avatarBtn.setAttribute("aria-label", t("avatar.aria.dyn", { name: p.name || "" }).trim());
  }
  function updateRequisitesUI() {
    const r = state.reqs || {};
    const walletValue = r.star || r.gram || r.card || t("wallet.req.none");
    const walletReq = $("#walletReq");
    if (walletReq) walletReq.textContent = walletValue;
    const profileReq = $("#profileReq");
    if (profileReq) profileReq.textContent = r.star || t("profile.req.none");
  }
  function getMyDeals() {
    const myId = state.id;
    return state.deals
      .filter((d) => d.sellerId === myId || d.buyerId === myId)
      .slice()
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }
  function renderHome() {
    const list = $("#dealList");
    if (!list) return;
    const deals = getMyDeals();
    if (!deals.length) {
      list.innerHTML = `
        <div class="empty-card">
          <span class="empty-card-ico">${ico("gift", "s26")}</span>
          <span>${t("home.empty")}</span>
        </div>`;
      return;
    }
    list.innerHTML = deals.map((d) => {
      const st = STATUS[d.status] || STATUS.pending_participant;
      const completed = d.status === "completed";
      const sumIcon = currencyIcon(d.currency, d.currency === "gram" ? "s22" : "s15");
      return `
        <button class="deal-item" type="button" data-deal-id="${escapeHtml(d.id)}">
          <span class="deal-thumb">${giftArtHtml(d)}</span>
          <span class="deal-info">
            <span class="deal-name">${escapeHtml(d.title || t("gift.defaultTitle"))}</span>
            <span class="deal-sum ${completed ? "is-completed" : ""}">${fmt(d.amount)}${sumIcon}</span>
            <span class="deal-status" style="color:${st.color}">${st.label}</span>
          </span>
        </button>`;
    }).join("");
  }

  /* ---------- global events ---------- */
  function bindGlobalEvents() {
    $$(".tab").forEach((tab) => {
      tab.addEventListener("click", () => showView(tab.dataset.tab));
    });
    const brand = $("#brandBtn");
    if (brand) brand.addEventListener("click", () => showView("home"));
    const avatarBtn = $("#avatarBtn");
    if (avatarBtn) avatarBtn.addEventListener("click", () => showView("profile"));
    const themeBtn = $("#themeBtn");
    if (themeBtn) {
      themeBtn.addEventListener("click", () => {
        state.theme = state.theme === "light" ? "dark" : "light";
        applyTheme();
        saveState();
        toast(t(state.theme === "light" ? "theme.light" : "theme.dark"));
      });
    }
    const langBtn = $("#langBtn");
    if (langBtn) {
      langBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        toggleLangPop();
      });
    }
    const langPop = $("#langPop");
    if (langPop) {
      langPop.addEventListener("click", (event) => {
        const row = event.target.closest("[data-lang]");
        if (!row) return;
        setLanguage(row.dataset.lang);
      });
    }

    // чип баланса открывает палитру валют (а не кошелёк)
    const balanceChip = $("#balanceChip");
    if (balanceChip) {
      balanceChip.addEventListener("click", (event) => {
        event.stopPropagation();
        toggleCurrencyPop();
      });
    }
    const currencyPop = $("#currencyPop");
    if (currencyPop) {
      currencyPop.addEventListener("click", (event) => {
        const row = event.target.closest("[data-currency]");
        if (!row) return;
        setActiveCurrency(row.dataset.currency);
      });
    }

    const scrim = $("#scrim");
    if (scrim) scrim.addEventListener("click", closeAllSheets);
    const confirmCancel = $("#confirmCancel");
    if (confirmCancel) confirmCancel.addEventListener("click", () => { confirmCallback = null; closeSheet(); });
    const confirmOk = $("#confirmOk");
    if (confirmOk) {
      confirmOk.addEventListener("click", () => {
        const cb = confirmCallback;
        confirmCallback = null;
        closeSheet();
        if (cb) {
          try { cb(); } catch (err) { console.error(err); }
        }
      });
    }
    const dealList = $("#dealList");
    if (dealList) {
      dealList.addEventListener("click", (event) => {
        const item = event.target.closest("[data-deal-id]");
        if (!item) return;
        const opener = window.RubUp && window.RubUp._openDeal;
        if (typeof opener === "function") opener(item.dataset.dealId);
      });
    }

    document.addEventListener("click", (event) => {
      const copyBtn = event.target.closest("[data-copy]");
      if (copyBtn) {
        event.preventDefault();
        copyText(copyBtn.dataset.copy, copyBtn.dataset.copyMsg || `Скопировано: ${copyBtn.dataset.copy}`);
        return;
      }
      const pasteBtn = event.target.closest("[data-paste]");
      if (pasteBtn) {
        event.preventDefault();
        pasteIntoInput(pasteBtn.dataset.paste);
        return;
      }
      const gotoBtn = event.target.closest("[data-goto]");
      if (gotoBtn) {
        const target = gotoBtn.dataset.goto === "deals" ? "home" : gotoBtn.dataset.goto;
        if (VIEW_IDS[target]) showView(target);
        return;
      }
      const closeBtn = event.target.closest("[data-close-sheet]");
      if (closeBtn) {
        event.preventDefault();
        closeSheet();
        return;
      }
      if (currencyPopOpen && !event.target.closest("#currencyPop") && !event.target.closest("#balanceChip")) {
        closeCurrencyPop();
      }
      if (langPopOpen && !event.target.closest("#langPop") && !event.target.closest("#langBtn")) {
        closeLangPop();
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (langPopOpen) closeLangPop();
      else if (currencyPopOpen) closeCurrencyPop();
      else if (sheetStack.length) closeSheet();
      else if (activeView === "deal") showView("home");
    });

    window.addEventListener("resize", () => {
      scheduleStarfield();
      if (currencyPopOpen) closeCurrencyPop();
      if (langPopOpen) closeLangPop();
    });
    window.addEventListener("orientationchange", () => window.setTimeout(scheduleStarfield, 120));
  }

  /* ---------- init ---------- */
  let bannerPepeAnimation = null;
  let bannerPepeReflectionAnimation = null;
  function initBannerPepe() {
    const host = $("#bannerPepe");
    if (!host || !window.lottie || bannerPepeAnimation) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    bannerPepeAnimation = window.lottie.loadAnimation({
      container: host,
      renderer: "svg",
      loop: !reducedMotion,
      autoplay: !reducedMotion,
      animationData: JSON.parse(JSON.stringify(window.RubUpPepeAnimation)),
      rendererSettings: {
        preserveAspectRatio: "xMidYMax meet",
        progressiveLoad: true,
        hideOnTransparent: true
      }
    });
    const reflection = $("#bannerPepeReflection");
    if (reflection) {
      bannerPepeReflectionAnimation = window.lottie.loadAnimation({
        container: reflection,
        renderer: "svg",
        loop: !reducedMotion,
        autoplay: !reducedMotion,
        animationData: JSON.parse(JSON.stringify(window.RubUpPepeAnimation)),
        rendererSettings: {
          preserveAspectRatio: "xMidYMax meet",
          progressiveLoad: true,
          hideOnTransparent: true
        }
      });
    }
  }
  function init() {
    initTelegram();
    applyLanguage();
    languageReady = true;
    applyTheme();
    hydrateCurrencyIcons();
    bindGlobalEvents();
    initStarfield();
    updateProfileUI();
    updateBalanceUI();
    updateRequisitesUI();
    renderHome();
    initBannerPepe();
    showView("home");
    window.setTimeout(() => moveTabIndicator(activeView), 0);
  }

  const RubUp = {
    get state() { return state; },
    set state(value) { state = value; },
    identity, DB,
    STATUS, CURRENCIES, CARD_CURRENCIES, GIFTS,
    $, $$, ico, t, currencyIcon, hydrateCurrencyIcons, cardBadge, giftArtHtml, moneyHtml, moneyText, fmt, roundMoney,
    parseAmount, sanitizeAmount, escapeHtml, formatDealDate,
    toast, copyText, saveState, freshState, loadState,
    showView, openSheet, closeSheet, closeAllSheets, confirmAction,
    applyTheme, applyLanguage, setLanguage, toggleLangPop, closeLangPop, refreshLanguage,
    updateBalanceUI, updateProfileUI, updateRequisitesUI, renderHome, getMyDeals,
    activeCurrency, balanceFor, currencyMeta, toggleCurrencyPop, closeCurrencyPop, setActiveCurrency,
    parseNftRef, nftImage, deriveGiftInfo, giftFromCatalog, generateCode, uniqueCode, uid,
    openDeal: (id) => { if (typeof RubUp._openDeal === "function") RubUp._openDeal(id); },
    _openDeal: null,
    resetDeal: null,
    currentDealId: null,
    refreshAll() {
      updateBalanceUI();
      updateProfileUI();
      updateRequisitesUI();
      renderHome();
    }
  };
  window.RubUp = RubUp;

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
