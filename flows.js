(function () {
  "use strict";

  const R = window.RubUp;
  if (!R) return;
  const { $, $$, ico, toast, escapeHtml, fmt, roundMoney } = R;
  const byId = (id) => document.getElementById(id);

  const API = (window.RUBUP_API || "").replace(/\/+$/, "");

  function normCode(code) {
    return String(code || "").trim().replace(/^#/, "").toUpperCase();
  }

  async function apiPost(path, body) {
    if (!API) return null;
    try {
      const r = await fetch(API + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body || {})
      });
      if (!r.ok) return null;
      return await r.json();
    } catch (e) { return null; }
  }
  async function apiGet(path) {
    if (!API) return null;
    try {
      const r = await fetch(API + path);
      if (!r.ok) return null;
      return await r.json();
    } catch (e) { return null; }
  }

  /* =========================================================
     CREATE DEAL
     ========================================================= */
  const sheetCreate = byId("sheetCreate");
  const giftLinkField = byId("giftLinkField");
  const giftLink = byId("giftLink");
  const giftLinkError = byId("giftLinkError");
  const giftChosen = byId("giftChosen");
  const giftChosenArt = byId("giftChosenArt");
  const giftChosenTitle = byId("giftChosenTitle");
  const amountField = byId("amountField");
  const dealAmount = byId("dealAmount");
  const amountError = byId("amountError");
  const amountSuffix = byId("amountSuffix");
  const giftList = byId("giftList");

  let payMethod = "stars";
  let cardCurrency = "RUB";
  let selectedGift = null;

  function clearFieldError(field, errorEl) {
    if (field) field.classList.remove("is-invalid");
    if (errorEl) { errorEl.textContent = ""; errorEl.hidden = true; }
  }
  function setFieldError(field, errorEl, message) {
    if (errorEl) { errorEl.textContent = message; errorEl.hidden = false; }
    if (field) {
      field.classList.remove("is-invalid");
      void field.offsetWidth;
      field.classList.add("is-invalid");
    }
  }

  function renderCardCurrencyGrid() {
    const grid = byId("cardCurGrid");
    if (!grid) return;
    grid.innerHTML = R.CARD_CURRENCIES.map((c) => `
      <button class="card-cur-tile ${cardCurrency === c.code ? "is-active" : ""}" type="button" data-card-cur="${c.code}">
        <span class="card-cur-glyph">${c.glyph}</span>
        <span class="card-cur-code">${c.code}</span>
      </button>`).join("");
    grid.querySelectorAll("[data-card-cur]").forEach((btn) => {
      btn.addEventListener("click", () => {
        cardCurrency = btn.dataset.cardCur;
        renderCardCurrencyGrid();
      });
    });
  }

  function applyPayMethod(method) {
    payMethod = ["stars", "gram", "card"].includes(method) ? method : "stars";
    $$(".pay-tile[data-pay]", sheetCreate).forEach((tile) => {
      const on = tile.dataset.pay === payMethod;
      tile.classList.toggle("is-active", on);
      tile.setAttribute("aria-checked", on ? "true" : "false");
    });

    const cardPicker = byId("cardCurrencyPicker");
    if (cardPicker) cardPicker.hidden = payMethod !== "card";
    if (payMethod === "card") renderCardCurrencyGrid();

    if (amountSuffix) {
      if (payMethod === "card") amountSuffix.innerHTML = '<span class="rub-symbol">₽</span>';
      else amountSuffix.innerHTML = R.currencyIcon(payMethod, payMethod === "gram" ? "s32" : "s24");
    }
  }

  function renderChosenGift() {
    const has = !!selectedGift;
    if (giftChosen) giftChosen.hidden = !has;
    if (has) {
      if (giftChosenArt) giftChosenArt.innerHTML = R.giftArtHtml(selectedGift);
      if (giftChosenTitle) giftChosenTitle.textContent = selectedGift.title;
    }
    const label = $("#openGiftPicker span");
    if (label) label.textContent = R.t(has ? "gift.replace" : "gift.add");
  }

  function clearCreateErrors() {
    clearFieldError(giftLinkField, giftLinkError);
    clearFieldError(amountField, amountError);
  }

  function resetCreateForm() {
    if (giftLink) giftLink.value = "";
    if (dealAmount) dealAmount.value = "";
    selectedGift = null;
    cardCurrency = "RUB";
    clearCreateErrors();
    applyPayMethod("stars");
    renderChosenGift();
  }

  function openCreateSheet() {
    resetCreateForm();
    R.openSheet("sheetCreate");
  }

  function renderGiftList() {
    if (!giftList) return;
    giftList.innerHTML = R.GIFTS.map((g) => {
      const selected = selectedGift && selectedGift.id === g.id;
      return `
        <button class="gift-item ${selected ? "is-selected" : ""}" type="button" data-gift-id="${escapeHtml(g.id)}">
          <span class="gift-item-art">${R.giftArtHtml(g)}</span>
          <span class="gift-item-meta">
            <span class="gift-item-title">${escapeHtml(g.title)}</span>
            <span class="gift-item-sub">${escapeHtml(g.note)}</span>
          </span>
          <span class="gift-item-price">${fmt(g.amount)} ${R.currencyIcon(g.currency, g.currency === "gram" ? "s22" : "s16")}</span>
        </button>`;
    }).join("");
  }

  function chooseGift(gift) {
    selectedGift = gift;
    giftLink.value = gift.link;
    clearFieldError(giftLinkField, giftLinkError);
    if (!dealAmount.value.trim()) dealAmount.value = String(gift.amount);
    clearFieldError(amountField, amountError);
    applyPayMethod(gift.currency === "card" ? "card" : gift.currency);
    renderChosenGift();
    R.closeSheet();
    toast(R.t("flows.giftAdded", { title: gift.title }));
  }

  async function handleCreateDeal() {
    clearCreateErrors();
    const link = giftLink.value.trim();
    const amount = R.parseAmount(dealAmount.value);
    const rawAmount = dealAmount.value.trim();
    let valid = true;

    if (!link) {
      setFieldError(giftLinkField, giftLinkError, R.t("create.err.link"));
      valid = false;
    } else if (link.length > 500) {
      setFieldError(giftLinkField, giftLinkError, R.t("create.err.linkLong"));
      valid = false;
    }
    if (!rawAmount) {
      setFieldError(amountField, amountError, R.t("create.err.amount"));
      valid = false;
    } else if (!isFinite(amount) || amount <= 0) {
      setFieldError(amountField, amountError, R.t("create.err.amountInvalid"));
      valid = false;
    } else if (amount > 1000000) {
      setFieldError(amountField, amountError, R.t("create.err.amountMax"));
      valid = false;
    }
    if (!valid) {
      if (giftLinkField.classList.contains("is-invalid")) giftLink.focus();
      else dealAmount.focus();
      return;
    }

    let info;
    if (selectedGift && selectedGift.link === link) {
      info = {
        title: selectedGift.title, slug: selectedGift.slug,
        image: selectedGift.image || selectedGift.art, art: selectedGift.image || selectedGift.art,
        tone: "nft", link: selectedGift.link
      };
    } else {
      info = R.deriveGiftInfo(link);
    }

    const deal = {
      id: R.uid("deal"),
      code: R.uniqueCode(),
      title: info.title,
      slug: info.slug || "",
      giftLink: info.link || link,
      image: info.image || "",
      art: info.image || info.art || "",
      artTone: info.tone || "nft",
      amount: roundMoney(amount),
      currency: payMethod,
      cardCurrency: payMethod === "card" ? cardCurrency : null,
      commissionRate: 0.05,
      status: "pending_participant",
      sellerId: R.state.id,
      sellerName: R.state.profile.name,
      buyerId: null,
      buyerName: null,
      createdAt: Date.now(),
      paidAt: null,
      giftSentAt: null,
      completedAt: null,
      isSeed: false
    };

    R.state.deals.unshift(deal);
    R.saveState();
    R.renderHome();
    R.closeAllSheets();

    await apiPost("/api/deal", {
      code: normCode(deal.code),
      title: deal.title,
      amount: deal.amount,
      currency: deal.currency,
      cardCurrency: deal.cardCurrency,
      sellerId: deal.sellerId,
      sellerName: deal.sellerName,
      giftLink: deal.giftLink,
      image: deal.image,
      status: deal.status,
      createdAt: deal.createdAt
    });

    toast(R.t("create.done"));
    R.openDeal(deal.id);
  }

  function bindCreate() {
    $$(".pay-tile[data-pay]", sheetCreate).forEach((tile) => {
      tile.addEventListener("click", () => applyPayMethod(tile.dataset.pay));
    });
    giftLink.addEventListener("input", () => {
      clearFieldError(giftLinkField, giftLinkError);
      if (selectedGift && giftLink.value.trim() !== selectedGift.link) {
        selectedGift = null;
        renderChosenGift();
      }
    });
    byId("removeGift").addEventListener("click", () => {
      selectedGift = null;
      giftLink.value = "";
      renderChosenGift();
      giftLink.focus();
    });
    byId("openGiftPicker").addEventListener("click", () => {
      renderGiftList();
      R.openSheet("sheetGifts", { stacked: true });
    });
    if (giftList) {
      giftList.addEventListener("click", (event) => {
        const btn = event.target.closest("[data-gift-id]");
        if (!btn) return;
        const gift = R.GIFTS.find((g) => g.id === btn.dataset.giftId);
        if (gift) chooseGift(gift);
      });
    }
    dealAmount.addEventListener("input", () => {
      const raw = dealAmount.value;
      const pos = dealAmount.selectionStart == null ? raw.length : dealAmount.selectionStart;
      const clean = R.sanitizeAmount(raw);
      if (clean !== raw) {
        dealAmount.value = clean;
        const nextPos = Math.max(0, pos - (raw.length - clean.length));
        try { dealAmount.setSelectionRange(nextPos, nextPos); } catch (err) {}
      }
      clearFieldError(amountField, amountError);
    });
    dealAmount.addEventListener("blur", () => {
      if (dealAmount.value.endsWith(".")) dealAmount.value = dealAmount.value.slice(0, -1);
    });
    dealAmount.addEventListener("keydown", (event) => {
      if (event.key === "Enter") { event.preventDefault(); handleCreateDeal(); }
    });
    byId("btnCreateDeal").addEventListener("click", handleCreateDeal);
    byId("quickCreate").addEventListener("click", openCreateSheet);
  }

  /* =========================================================
     JOIN DEAL
     ========================================================= */
  const sheetJoin = byId("sheetJoin");
  const joinField = byId("joinField");
  const joinCode = byId("joinCode");
  const joinError = byId("joinError");

  function updateJoinFloat() {
    if (joinCode) joinCode.classList.toggle("has-value", !!joinCode.value);
  }
  function clearJoinError() {
    if (joinError) { joinError.textContent = ""; joinError.hidden = true; }
    if (joinField) joinField.classList.remove("is-invalid");
  }
  function showJoinError(message) {
    if (joinError) { joinError.textContent = message; joinError.hidden = false; }
    if (joinField) {
      joinField.classList.remove("is-invalid");
      void joinField.offsetWidth;
      joinField.classList.add("is-invalid");
    }
    if (joinCode) joinCode.focus();
  }
  function openJoinSheet() {
    joinCode.value = "";
    clearJoinError();
    updateJoinFloat();
    R.openSheet("sheetJoin", { focus: "joinCode" });
  }
  function extractDealCode(raw) {
    let s = String(raw == null ? "" : raw).trim();
    if (!s) return "";
    if (/^https?:\/\//i.test(s)) {
      try {
        const url = new URL(s);
        const start = url.searchParams.get("start") || url.searchParams.get("tgaddr") || "";
        if (start) {
          const m1 = start.match(/deal[_-]([a-z0-9]{6,12})/i);
          if (m1) return m1[1].toLowerCase();
          const m2 = start.match(/([a-z0-9]{6,12})/i);
          if (m2) return m2[1].toLowerCase();
        }
        const segs = url.pathname.split("/").filter(Boolean);
        for (let i = segs.length - 1; i >= 0; i--) {
          const m = segs[i].match(/^([a-z0-9]{6,12})$/i);
          if (m) return m[1].toLowerCase();
        }
      } catch (err) {}
    }
    s = s.replace(/^#/, "").replace(/^deal[_-]/i, "");
    const tail = s.match(/([a-z0-9]{6,12})\s*$/i);
    if (tail) return tail[1].toLowerCase();
    return s.replace(/[^a-z0-9]/gi, "").toLowerCase();
  }
  function findDealByCode(raw) {
    const code = extractDealCode(raw);
    if (!code || code.length < 6) return null;
    return R.state.deals.find((d) => {
      const dc = normCode(d.code).toLowerCase();
      const di = String(d.id || "").toLowerCase();
      const shortId = di.replace(/^deal[_-]/, "");
      return dc === code || di === code || shortId === code;
    }) || null;
  }

  async function handleFindDeal() {
    const raw = joinCode.value.trim();
    if (!raw) { showJoinError(R.t("join.err.empty")); return; }

    let deal = findDealByCode(raw);

    if (!deal && API) {
      const code = extractDealCode(raw);
      if (code && code.length >= 6) {
        const remote = await apiGet("/api/deal/" + normCode(code));
        if (remote && remote.code) {
          deal = {
            id: "deal_" + String(remote.code).toLowerCase(),
            code: normCode(remote.code),
            title: remote.title,
            amount: remote.amount,
            currency: remote.currency,
            cardCurrency: remote.card_currency || null,
            sellerId: remote.seller_id,
            sellerName: remote.seller_name,
            buyerId: remote.buyer_id,
            buyerName: remote.buyer_name,
            giftLink: remote.gift_link,
            image: remote.image,
            art: remote.image,
            artTone: "nft",
            status: remote.status,
            commissionRate: 0.05,
            createdAt: remote.created_at,
            paidAt: remote.paid_at,
            giftSentAt: null,
            completedAt: remote.completed_at,
            isSeed: false
          };
          R.state.deals.push(deal);
          R.saveState();
          R.renderHome();
        }
      }
    }

    if (!deal) {
      showJoinError(R.t("join.err.notFound"));
      toast(R.t("join.notFound.toast"));
      return;
    }
    R.closeAllSheets();
    R.openDeal(deal.id);
  }

  function bindJoin() {
    joinCode.addEventListener("input", () => {
      clearJoinError();
      updateJoinFloat();
    });
    joinCode.addEventListener("keydown", (event) => {
      if (event.key === "Enter") { event.preventDefault(); handleFindDeal(); }
    });
    byId("btnFindDeal").addEventListener("click", handleFindDeal);
    byId("quickJoin").addEventListener("click", openJoinSheet);
  }

  /* =========================================================
     REQUISITES
     ========================================================= */
  function openReqsSheet() {
    byId("reqStar").value = R.state.reqs.star || "";
    byId("reqGram").value = R.state.reqs.gram || "";
    byId("reqCard").value = R.state.reqs.card || "";
    byId("reqPhone").value = R.state.reqs.phone || "";
    const stacked = !!document.querySelector(".sheet.is-open");
    R.openSheet("sheetReqs", { stacked });
  }
  function handleSaveReqs() {
    const openSheets = $$(".sheet.is-open").map((el) => el.id);
    const wasOverWithdraw = openSheets.includes("sheetWithdraw") && openSheets[openSheets.length - 1] === "sheetReqs";
    let star = byId("reqStar").value.trim().replace(/\s+/g, "");
    if (star && !star.startsWith("@")) star = "@" + star;
    if (star === "@") star = "";
    R.state.reqs = {
      star,
      gram: byId("reqGram").value.trim(),
      card: byId("reqCard").value.trim().replace(/\s+/g, " "),
      phone: byId("reqPhone").value.trim()
    };
    R.saveState();
    R.updateRequisitesUI();
    R.closeSheet();
    if (wasOverWithdraw && typeof R.renderWithdrawSheet === "function") R.renderWithdrawSheet();
    toast(R.t("reqs.saved"));
  }
  function bindReqs() {
    byId("btnSaveReq").addEventListener("click", handleSaveReqs);
    byId("btnRequisites").addEventListener("click", openReqsSheet);
    byId("walletReqCard").addEventListener("click", openReqsSheet);
    byId("btnEditReq").addEventListener("click", openReqsSheet);
  }

  /* =========================================================
     WITHDRAW
     ========================================================= */
  const WD_CFG = {
    stars: { labelKey: "wd.label.stars", reqPrefixKey: "wd.reqPrefix.stars" },
    gram: { labelKey: "wd.label.gram", reqPrefixKey: "wd.reqPrefix.gram" },
    card: { labelKey: "wd.label.card", reqPrefixKey: "wd.reqPrefix.card" }
  };
  let withdrawMethod = "stars";
  let withdrawDraft = "";
  const withdrawContent = byId("withdrawContent");

  function completedSellerDeals() {
    const myId = R.state.id;
    return R.state.deals.filter((d) => d.sellerId === myId && d.status === "completed").length;
  }
  function reqForMethod(method) {
    if (method === "stars") return R.state.reqs.star || "";
    if (method === "gram") return R.state.reqs.gram || "";
    return R.state.reqs.card || "";
  }
  function openWithdrawSheet(preferred) {
    if (preferred && WD_CFG[preferred]) withdrawMethod = preferred;
    else withdrawMethod = "stars";
    withdrawDraft = "";
    renderWithdrawSheet();
    R.openSheet("sheetWithdraw");
  }
  function renderWithdrawSheet() {
    if (!withdrawContent) return;
    const done = completedSellerDeals();
    if (done < 2) {
      withdrawContent.innerHTML = `
        <div class="withdraw-empty">
          <div class="withdraw-empty-ico">${ico("lock", "s30")}</div>
          <h3>${R.t("wd.empty.title")}</h3>
          <p>${R.t(done === 0 ? "wd.empty.p0" : "wd.empty.p1")}</p>
          <div class="wd-progress"><span style="width:${Math.min(100, (done / 2) * 100)}%"></span></div>
          <div class="wd-progress-label">${R.t("wd.progress", { done: done })}</div>
          <button class="btn btn-secondary btn-block" id="wdCloseBtn" type="button">${R.t("wd.ok")}</button>
        </div>`;
      const closeBtn = byId("wdCloseBtn");
      if (closeBtn) closeBtn.addEventListener("click", R.closeSheet);
      return;
    }

    const method = withdrawMethod;
    const cfg = WD_CFG[method];
    const label = R.t(cfg.labelKey);
    const req = reqForMethod(method);
    let availHtml = "";
    if (method === "stars") availHtml = `<span>${R.t("wd.avail")}</span><b>${fmt(R.state.balance.stars)} ${R.currencyIcon("stars", "s18")}</b>`;
    else if (method === "gram") availHtml = `<span>${R.t("wd.avail")}</span><b>${fmt(R.state.balance.gram)} ${R.currencyIcon("gram", "s26")}</b>`;
    else availHtml = `<span>${R.t("wd.method")}</span><b>${R.t("wd.avail.card")}</b>`;

    const suffix = method === "card"
      ? '<span class="rub-symbol">₽</span>'
      : R.currencyIcon(method, method === "gram" ? "s32" : "s24");
    const reqBlock = req
      ? `<div class="info-box">${ico("check-circle", "s18")}<span>${R.t(cfg.reqPrefixKey)}: <b>${escapeHtml(req)}</b></span></div>`
      : `<div class="alert-box" style="margin-top:0">
           <span class="alert-icon">${ico("warning", "s20")}</span>
           <span class="alert-text">${R.t("wd.alert.req", { method: label })}</span>
         </div>
         <button class="btn btn-secondary btn-block" id="wdReqsBtn" type="button" style="height:48px;border-radius:16px;font-size:14.5px;margin-top:10px">${R.t("wd.needReqs")}</button>`;

    withdrawContent.innerHTML = `
      <h3 class="sheet-title">${R.t("wd.title")}</h3>
      <p class="sheet-desc">${R.t("wd.desc", { done: done })}</p>
      <div class="pay-grid" role="radiogroup" aria-label="${escapeHtml(R.t("wd.aria.method"))}">
        <button class="pay-tile ${method === "stars" ? "is-active" : ""}" type="button" data-wd="stars" role="radio" aria-checked="${method === "stars"}">
          ${R.currencyIcon("stars", "s30")}<span>${R.t("wd.label.stars")}</span>
        </button>
        <button class="pay-tile ${method === "gram" ? "is-active" : ""}" type="button" data-wd="gram" role="radio" aria-checked="${method === "gram"}">
          ${R.currencyIcon("gram", "s36")}<span>${R.t("wd.label.gram")}</span>
        </button>
        <button class="pay-tile ${method === "card" ? "is-active" : ""}" type="button" data-wd="card" role="radio" aria-checked="${method === "card"}">
          ${R.currencyIcon("card", "s29")}<span>${R.t("wd.label.card")}</span>
        </button>
      </div>
      <div class="wd-avail">${availHtml}</div>
      <div class="field" id="wdAmountField">
        <input id="wdAmount" type="text" inputmode="decimal" autocomplete="off" placeholder="${escapeHtml(R.t("wd.amount.ph"))}" aria-label="${escapeHtml(R.t("wd.amount.ph"))}" value="${escapeHtml(withdrawDraft)}">
        <span class="amount-suffix">${suffix}</span>
      </div>
      <p class="field-error" id="wdError" role="alert" hidden></p>
      <div class="wd-note">
        ${reqBlock}
        <p class="pay-hint" style="margin:12px 2px 12px">${R.t("wd.note")}</p>
      </div>
      <button class="btn btn-primary btn-block" id="wdSubmit" type="button">${R.t("wd.submit")}</button>`;

    $$("[data-wd]", withdrawContent).forEach((tile) => {
      tile.addEventListener("click", () => {
        const input = byId("wdAmount");
        if (input) withdrawDraft = input.value;
        withdrawMethod = tile.dataset.wd;
        renderWithdrawSheet();
      });
    });
    const reqBtn = byId("wdReqsBtn");
    if (reqBtn) reqBtn.addEventListener("click", openReqsSheet);

    const input = byId("wdAmount");
    const field = byId("wdAmountField");
    const errorEl = byId("wdError");
    input.addEventListener("input", () => {
      const raw = input.value;
      const pos = input.selectionStart == null ? raw.length : input.selectionStart;
      const clean = R.sanitizeAmount(raw);
      if (clean !== raw) {
        input.value = clean;
        const nextPos = Math.max(0, pos - (raw.length - clean.length));
        try { input.setSelectionRange(nextPos, nextPos); } catch (err) {}
      }
      withdrawDraft = input.value;
      clearFieldError(field, errorEl);
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") { event.preventDefault(); submitWithdraw(); }
    });
    byId("wdSubmit").addEventListener("click", submitWithdraw);

    function submitWithdraw() {
      const amount = R.parseAmount(input.value);
      const rawValue = input.value.trim();
      const fail = (message) => {
        setFieldError(field, errorEl, message);
        input.focus();
      };
      if (!rawValue) { fail(R.t("wd.err.empty")); return; }
      if (!isFinite(amount) || amount <= 0) { fail(R.t("wd.err.invalid")); return; }
      if (method === "stars" && amount > R.state.balance.stars) { fail(R.t("wd.err.stars")); return; }
      if (method === "gram" && amount > R.state.balance.gram) { fail(R.t("wd.err.gram")); return; }
      if (!req) { fail(R.t("wd.err.reqs")); return; }

      if (method === "stars") R.state.balance.stars = roundMoney(R.state.balance.stars - amount);
      if (method === "gram") R.state.balance.gram = roundMoney(R.state.balance.gram - amount);
      R.state.withdrawals.unshift({
        id: R.uid("wd"), method, amount: roundMoney(amount), requisite: req,
        status: "processing", createdAt: Date.now()
      });
      R.saveState();
      R.updateBalanceUI();
      withdrawDraft = "";
      R.closeAllSheets();
      toast(R.t("wd.sent." + method));
    }
  }
  function bindWithdraw() {
    byId("btnWithdraw").addEventListener("click", () => openWithdrawSheet("stars"));
    byId("walletCardRow").addEventListener("click", () => openWithdrawSheet("card"));
  }

  /* =========================================================
     EXPORT & INIT
     ========================================================= */
  R.openCreateSheet = openCreateSheet;
  R.openJoinSheet = openJoinSheet;
  R.openReqsSheet = openReqsSheet;
  R.openWithdrawSheet = openWithdrawSheet;
  R.renderWithdrawSheet = renderWithdrawSheet;
  R.renderGiftList = renderGiftList;
  R.renderChosenGift = renderChosenGift;
  R.apiPost = apiPost;
  R.apiGet = apiGet;

  bindCreate();
  bindJoin();
  bindReqs();
  bindWithdraw();
})();
