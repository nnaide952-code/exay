/* =========================================================
   RubUP — локальная база данных (localStorage)
   ---------------------------------------------------------
   Структура:
     rubup_db = {
       schema: 3,
       currentUserId: "tg_123456" | "demo-user",
       users: {
         "<userId>": {
           id, createdAt, updatedAt,
           profile:  { name, handle, avatar, tgId, username },
           theme, lang, activeCurrency,
           balance:  { stars, gram, cards: { RUB, KZT, UAH, BYN, AZN, AMD, EUR, UZS } },
           reqs:     { star, gram, card, phone },
           stats:    { completedAsSeller, completedAsBuyer, activeDeals, createdDeals, totalDeals, withdrawals },
           deals:    [ ... ],
           withdrawals: [ ... ]
         }
       }
     }

   У каждого пользователя (id из Telegram) — своя запись со своими
   сделками, балансом, реквизитами и настройками.
   Позже этот слой можно заменить на запросы к боту/API:
   наружу торчат только getIdentity / openUser / saveUser / resetUser / readDb.
   ========================================================= */
(function () {
  "use strict";

  const DB_KEY = "rubup_db";
  const LEGACY_KEY = "rubup_miniapp_v2";
  const SCHEMA = 3;
  const PARTNER_ID = "partner_traper";
  const PARTNER_NAME = "traper";
  const CARD_CODES = ["RUB", "KZT", "UAH", "BYN", "AZN", "AMD", "EUR", "UZS"];

  const DEMO_IDENTITY = {
    id: "demo-user",
    tgId: null,
    name: "藍色的",
    handle: "@truebarp",
    username: "truebarp",
    avatar: "assets/avatar.svg",
    demo: true
  };

  function nftImage(slug, size) {
    return `https://nft.fragment.com/gift/${slug}.${size || "medium"}.jpg`;
  }

  function zeroCards() {
    const cards = {};
    CARD_CODES.forEach((code) => { cards[code] = 0; });
    return cards;
  }

  /* ---------- личность пользователя ---------- */
  function getIdentity() {
    try {
      const tg = window.Telegram && window.Telegram.WebApp;
      const u = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;
      if (u && u.id) {
        const first = u.first_name || "";
        const last = u.last_name || "";
        const username = u.username || "";
        const name = (first + " " + last).trim() || username || ("User " + u.id);
        return {
          id: "tg_" + u.id,
          tgId: u.id,
          name: name,
          handle: username ? "@" + username : "id" + u.id,
          username: username,
          avatar: u.photo_url || "assets/avatar.svg",
          demo: false
        };
      }
    } catch (err) { /* вне Telegram — демо-пользователь */ }
    return Object.assign({}, DEMO_IDENTITY);
  }

  /* ---------- стартовые данные нового пользователя ---------- */
  function seedDeals(user) {
    // Новые пользователи начинают без искусственно добавленных сделок.
    return [];
  }

  function computeStats(user) {
    const id = user.id;
    const deals = Array.isArray(user.deals) ? user.deals : [];
    user.stats = {
      completedAsSeller: deals.filter((d) => d.sellerId === id && d.status === "completed").length,
      completedAsBuyer: deals.filter((d) => d.buyerId === id && d.status === "completed").length,
      activeDeals: deals.filter((d) => (d.sellerId === id || d.buyerId === id) && !["completed", "cancelled"].includes(d.status)).length,
      createdDeals: deals.filter((d) => d.sellerId === id).length,
      totalDeals: deals.filter((d) => d.sellerId === id || d.buyerId === id).length,
      withdrawals: Array.isArray(user.withdrawals) ? user.withdrawals.length : 0
    };
    user.updatedAt = Date.now();
    return user;
  }

  function seedUser(identity) {
    const ident = identity || getIdentity();
    const user = {
      schema: SCHEMA,
      id: ident.id,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      profile: {
        name: ident.name || "Пользователь",
        handle: ident.handle || "",
        avatar: ident.avatar || "assets/avatar.svg",
        tgId: ident.tgId || null,
        username: ident.username || ""
      },
      theme: "dark",
      lang: "ru",
      activeCurrency: "stars",
      balance: { stars: 100, gram: 0, cards: zeroCards() },
      reqs: {
        star: ident.username ? "@" + ident.username : (ident.demo ? "@truebarp" : ""),
        gram: "", card: "", phone: ""
      },
      stats: {},
      deals: [],
      withdrawals: []
    };
    user.deals = seedDeals(user);
    return computeStats(user);
  }

  /* ---------- чтение / запись ---------- */
  function emptyDb() {
    return { schema: SCHEMA, currentUserId: null, users: {} };
  }

  function readDb() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.schema === SCHEMA && parsed.users && typeof parsed.users === "object") {
          return { schema: SCHEMA, currentUserId: parsed.currentUserId || null, users: parsed.users };
        }
      }
      if (localStorage.getItem(LEGACY_KEY)) localStorage.removeItem(LEGACY_KEY);
    } catch (err) { /* localStorage недоступен — работаем в памяти */ }
    return emptyDb();
  }

  function writeDb(db) {
    try {
      db.schema = SCHEMA;
      localStorage.setItem(DB_KEY, JSON.stringify(db));
      return true;
    } catch (err) {
      return false;
    }
  }

  function normalizeUser(user, identity) {
    const base = seedUser(identity);
    if (!user || typeof user !== "object") return base;
    user.schema = SCHEMA;
    user.id = base.id;
    user.createdAt = user.createdAt || base.createdAt;
    user.updatedAt = user.updatedAt || Date.now();
    const ident = identity || getIdentity();
    user.profile = Object.assign({}, base.profile, user.profile || {});
    if (ident && !ident.demo) {
      // профиль из Telegram всегда актуальнее локальной копии
      user.profile.name = ident.name;
      user.profile.handle = ident.handle;
      user.profile.avatar = ident.avatar || "assets/avatar.svg";
      user.profile.tgId = ident.tgId || null;
      user.profile.username = ident.username || "";
    } else if (ident) {
      user.profile.name = user.profile.name || ident.name;
      user.profile.handle = user.profile.handle || ident.handle;
      user.profile.avatar = user.profile.avatar || ident.avatar;
    }
    if (user.theme !== "light" && user.theme !== "dark") user.theme = "dark";
    if (!["ru", "en", "zh"].includes(user.lang)) user.lang = "ru";
    user.balance = user.balance || {};
    user.balance.stars = Number.isFinite(Number(user.balance.stars)) ? Number(user.balance.stars) : 0;
    user.balance.gram = Number.isFinite(Number(user.balance.gram)) ? Number(user.balance.gram) : 0;
    user.balance.cards = Object.assign(zeroCards(), user.balance.cards || {});
    CARD_CODES.forEach((code) => {
      const v = Number(user.balance.cards[code]);
      user.balance.cards[code] = Number.isFinite(v) ? v : 0;
    });
    const allowedCurrencies = ["stars", "gram"].concat(CARD_CODES);
    if (!allowedCurrencies.includes(user.activeCurrency)) user.activeCurrency = "stars";
    user.reqs = Object.assign({ star: "", gram: "", card: "", phone: "" }, user.reqs || {});
    user.deals = Array.isArray(user.deals) ? user.deals : base.deals;
    user.withdrawals = Array.isArray(user.withdrawals) ? user.withdrawals : [];
    // совместимость со старыми записями, где участник обозначался как "me"
    user.deals.forEach((d) => {
      if (d.sellerId === "me") d.sellerId = user.id;
      if (d.buyerId === "me") d.buyerId = user.id;
    });
    return computeStats(user);
  }

  function openUser(identity) {
    const ident = identity || getIdentity();
    const db = readDb();
    let user = db.users[ident.id];
    if (!user) user = seedUser(ident);
    user = normalizeUser(user, ident);
    db.users[user.id] = user;
    db.currentUserId = user.id;
    writeDb(db);
    return user;
  }

  function saveUser(user, identity) {
    if (!user || !user.id) return false;
    const ident = identity || getIdentity();
    const db = readDb();
    user.profile = user.profile || {};
    user.profile.avatar = user.profile.avatar || "assets/avatar.svg";
    computeStats(user);
    db.users[user.id] = user;
    db.currentUserId = user.id;
    return writeDb(db);
  }

  function resetUser(identity) {
    const ident = identity || getIdentity();
    const db = readDb();
    const user = seedUser(ident);
    db.users[user.id] = user;
    db.currentUserId = user.id;
    writeDb(db);
    return user;
  }

  function listUsers() {
    const db = readDb();
    return Object.keys(db.users).map((id) => {
      const u = db.users[id];
      return { id: id, name: u.profile && u.profile.name, handle: u.profile && u.profile.handle, deals: Array.isArray(u.deals) ? u.deals.length : 0 };
    });
  }

  window.RubUpDB = {
    DB_KEY, SCHEMA, CARD_CODES, PARTNER_ID, PARTNER_NAME, DEMO_IDENTITY,
    nftImage, zeroCards,
    getIdentity, seedUser, openUser, saveUser, resetUser, readDb, listUsers
  };
})();
