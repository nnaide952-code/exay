(function () {
  "use strict";

  const R = window.RubUp;
  if (!R) return;
  const { ico, toast, escapeHtml, fmt, roundMoney } = R;
  const view = document.getElementById("view-deal");
  const SUPPORT = "@RubUpOfficialManager";
  const CANCELLABLE = ["pending_participant", "awaiting_payment"];

  let pollTimer = null;

  function normCode(code) {
    return String(code || "").trim().replace(/^#/, "").toUpperCase();
  }

  function dealLink(d) {
    return `https://t.me/RubUpBotApp?startapp=deal_${normCode(d.code)}`;
  }
  function roleOf(d) {
    const myId = R.state.id;
    if (d.sellerId === myId) return "seller";
    if (d.buyerId === myId) return "buyer";
    return "guest";
  }
  function computeTotals(d) {
    const amount = roundMoney(d.amount || 0);
    const rate = typeof d.commissionRate === "number" ? d.commissionRate : 0.05;
    const total = roundMoney(amount * (1 + rate));
    return { amount, rate, commission: roundMoney(total - amount), total };
  }
  function pct(rate) {
    const value = Math.round(rate * 1000) / 10;
    return String(value).replace(".", ",");
  }
  function handleInline(handle) {
    const msg = R.t("deal.copyHandle", { handle: handle });
    const aria = R.t("deal.copyHandle.aria", { handle: handle });
    return `<button class="handle-inline" type="button" data-copy="${escapeHtml(handle)}" data-copy-msg="${escapeHtml(msg)}" aria-label="${escapeHtml(aria)}"><span>${escapeHtml(handle)}</span>${ico("copy", "s15")}</button>`;
  }
  function currencyWord(currency) {
    if (currency === "gram") return "GRAM";
    if (currency === "card") return "₽";
    return "⭐";
  }

  function membersCard(d, role) {
    const you = (r) => (role === r ? R.t("deal.role.you") : "");
    const sellerName = d.sellerId === R.state.id ? R.state.profile.name : (d.sellerName || R.t("deal.role.seller"));
    const buyerName = d.buyerId === R.state.id ? R.state.profile.name : (d.buyerName || "");
    const seller = `
      <div class="member">
        <span class="member-avatar">${ico("user", "s20")}</span>
        <span class="member-meta">
          <span class="member-name">${escapeHtml(sellerName)}</span>
          <span class="member-role">${R.t("deal.role.seller")}${you("seller")}</span>
        </span>
      </div>`;
    const buyer = buyerName
      ? `
      <div class="member">
        <span class="member-avatar">${ico("user", "s20")}</span>
        <span class="member-meta">
          <span class="member-name">${escapeHtml(buyerName)}</span>
          <span class="member-role">${R.t("deal.role.buyer")}${you("buyer")}</span>
        </span>
      </div>`
      : `
      <div class="member">
        <span class="member-avatar">${ico("user", "s20")}</span>
        <span class="member-meta">
          <span class="member-name">${R.t("deal.role.waitingBuyer")}</span>
          <span class="member-role">${R.t("deal.role.buyer")}</span>
        </span>
      </div>`;
    return `<div class="deal-card"><h3 class="card-title">${R.t("deal.members")}</h3>${seller}${buyer}</div>`;
  }

  function inviteCard(d) {
    const link = dealLink(d);
    const code = normCode(d.code);
    return `
      <div class="invite-card">
        <div class="invite-row">
          <span class="invite-meta">
            <span class="invite-label">${R.t("deal.invite.link")}</span>
            <span class="invite-value">${escapeHtml(link)}</span>
          </span>
          <button class="copy-btn" type="button" data-copy="${escapeHtml(link)}" data-copy-msg="${escapeHtml(R.t("deal.invite.linkCopied"))}" aria-label="${escapeHtml(R.t("deal.invite.copyLink.aria"))}">${ico("copy", "s18")}</button>
        </div>
        <div class="invite-row">
          <span class="invite-meta">
            <span class="invite-label">${R.t("deal.invite.code")}</span>
            <span class="invite-value">${escapeHtml(code)}</span>
          </span>
          <button class="copy-btn" type="button" data-copy="${escapeHtml(code)}" data-copy-msg="${escapeHtml(R.t("deal.invite.codeCopied"))}" aria-label="${escapeHtml(R.t("deal.invite.copyCode.aria"))}">${ico("copy", "s18")}</button>
        </div>
      </div>`;
  }

  function summaryCard(d) {
    const t = computeTotals(d);
    const cur = d.currency;
    return `
      <div class="deal-card">
        <h3 class="card-title">${R.t("deal.summary")}</h3>
        <div class="summary-row">
          <span class="summary-label">${R.t("deal.summary.amount")}</span>
          <span class="summary-value">${R.moneyHtml(t.amount, cur, "s15")}</span>
        </div>
        <div class="summary-row">
          <span class="summary-label">${R.t("deal.summary.commission", { pct: pct(t.rate) })}</span>
          <span class="summary-value">${R.moneyHtml(t.commission, cur, "s15")}</span>
        </div>
        <div class="summary-row total">
          <span class="summary-label">${R.t("deal.summary.total")}</span>
          <span class="summary-value">${R.moneyHtml(t.total, cur, "s15")}</span>
        </div>
      </div>`;
  }

  function completedText(d) {
    const sellerIsMe = d.sellerId === R.state.id;
    const amount = fmt(d.amount);
    if (!sellerIsMe) {
      if (d.buyerId === R.state.id) return R.t("deal.completed.buyer");
      return R.t("deal.completed.guest");
    }
    if (d.currency === "stars") return R.t("deal.completed.seller.stars", { amount: amount });
    if (d.currency === "gram") return R.t("deal.completed.seller.gram", { amount: amount });
    return R.t("deal.completed.seller.card", { amount: amount, support: SUPPORT });
  }

  function paymentCard(d, role) {
    const t = computeTotals(d);
    const cur = d.currency;
    const method = (R.CURRENCIES[cur] || R.CURRENCIES.stars).label;
    const status = d.status;

    if (status === "awaiting_payment") {
      if (role === "buyer") {
        return `
          <div class="deal-card pay-card">
            <h3 class="card-title">${R.t("deal.pay.title")}</h3>
            <p class="card-text">${R.t("deal.pay.buyer.wait", { method: escapeHtml(method) })}</p>
            <div class="pay-total-row">
              <span>${R.t("deal.pay.toPay")}</span>
              ${R.moneyHtml(t.total, cur, "s16")}
            </div>
            <button class="btn btn-primary btn-block" type="button" data-deal-action="mark-paid">${R.t("deal.pay.paidBtn")}</button>
            <p class="pay-hint">${R.t("deal.pay.buyer.hint", { support: SUPPORT })}</p>
          </div>`;
      }
      if (role === "seller") {
        return `
          <div class="deal-card pay-card">
            <h3 class="card-title">${R.t("deal.pay.title")}</h3>
            <p class="card-text">${R.t("deal.pay.seller.wait")}</p>
            <div class="pay-total-row">
              <span>${R.t("deal.pay.seller.toPay")}</span>
              ${R.moneyHtml(t.total, cur, "s16")}
            </div>
            <div class="info-box">
              ${ico("clock", "s20")}
              <span>${R.t("deal.pay.seller.waitInfo", { handle: handleInline(SUPPORT) })}</span>
            </div>
          </div>`;
      }
      return "";
    }

    if (status === "payment_confirmed") {
      if (role === "seller") {
        return `
          <div class="deal-card pay-card">
            <h3 class="card-title">${R.t("deal.pay.title")}</h3>
            <div class="paid-line">${ico("check-circle", "s22")}<span>${R.t("deal.pay.confirmed")}</span></div>
            <div class="info-box info-box-teal">
              ${ico("gift", "s20")}
              <span>${R.t("deal.pay.seller.transferInfo")}</span>
            </div>
            <div class="account-box">
              <span class="account-ico">${ico("shield", "s27")}</span>
              <span class="account-meta">
                <span class="account-label">${R.t("deal.pay.accountOnly")}</span>
                <button class="account-handle" type="button" data-copy="${SUPPORT}" data-copy-msg="${escapeHtml(R.t("deal.copyHandle", { handle: SUPPORT }))}" aria-label="${escapeHtml(R.t("deal.copyHandle.aria", { handle: SUPPORT }))}">
                  <span>${SUPPORT}</span>
                  ${ico("copy", "s16")}
                </button>
              </span>
            </div>
            <div class="alert-box">
              <span class="alert-icon">${ico("warning", "s22")}</span>
              <span class="alert-text">${R.t("deal.pay.warn")}</span>
            </div>
            <button class="btn btn-primary btn-block" type="button" data-deal-action="confirm-transfer">${R.t("deal.pay.confirmTransfer")}</button>
          </div>`;
      }
      if (role === "buyer") {
        return `
          <div class="deal-card pay-card">
            <h3 class="card-title">${R.t("deal.pay.title")}</h3>
            <div class="paid-line">${ico("check-circle", "s22")}<span>${R.t("deal.pay.confirmed")}</span></div>
            <div class="info-box">
              ${ico("clock", "s20")}
              <span>${R.t("deal.pay.waitingTransfer", { handle: handleInline(SUPPORT) })}</span>
            </div>
          </div>`;
      }
      return "";
    }

    if (status === "awaiting_receipt") {
      if (role === "seller") {
        return `
          <div class="deal-card pay-card">
            <h3 class="card-title">${R.t("deal.pay.title")}</h3>
            <div class="paid-line">${ico("check-circle", "s22")}<span>${R.t("deal.pay.confirmed")}</span></div>
            <p class="card-text" style="margin-top:12px">${R.t("deal.pay.giftSent")}</p>
          </div>`;
      }
      if (role === "buyer") {
        return `
          <div class="deal-card pay-card">
            <h3 class="card-title">${R.t("deal.pay.title")}</h3>
            <div class="paid-line">${ico("check-circle", "s22")}<span>${R.t("deal.pay.confirmed")}</span></div>
            <div class="info-box">
              ${ico("clock", "s20")}
              <span>${R.t("deal.pay.waitingTransfer", { handle: handleInline(SUPPORT) })}</span>
            </div>
            <button class="btn btn-primary btn-block" type="button" data-deal-action="confirm-receipt">${R.t("deal.pay.confirmReceipt")}</button>
          </div>`;
      }
      return "";
    }

    if (status === "completed") {
      return `
        <div class="deal-card pay-card">
          <div class="paid-line">${ico("check-circle", "s22")}<span>${R.t("deal.pay.dealDone")}</span></div>
          <p class="card-text" style="margin-top:12px">${completedText(d)}</p>
        </div>`;
    }

    return "";
  }

  function cancelledCard() {
    return `
      <div class="deal-card">
        <div class="cancel-line">${ico("x", "s20")}<span>${R.t("deal.cancel.done")}</span></div>
        <p class="card-text">${R.t("deal.cancel.text")}</p>
      </div>`;
  }

  function disputedCard() {
    return `
      <div class="deal-card">
        <div class="cancel-line">${ico("warning", "s20")}<span>${R.t("deal.dispute.title")}</span></div>
        <p class="card-text">${R.t("deal.dispute.text", { support: SUPPORT })}</p>
      </div>`;
  }

  function guestActionHtml(d, role) {
    if (role !== "guest") return "";
    if (d.status === "pending_participant") {
      return `
        <div class="deal-action-wrap">
          <button class="btn btn-primary btn-block btn-join" type="button" data-deal-action="join">
            ${ico("login", "s22")}<span>${R.t("deal.join.guest")}</span>
          </button>
        </div>`;
    }
    return `
      <div class="deal-card">
        <div class="info-box" style="margin-top:0">
          ${ico("lock", "s20")}
          <span>${R.t("deal.join.unavailable")}</span>
        </div>
      </div>`;
  }

  function cancelButtonHtml(d, role) {
    if (role === "guest" || !CANCELLABLE.includes(d.status)) return "";
    return `<button class="btn-cancel" type="button" data-deal-action="cancel">${R.t("deal.cancel.btn")}</button>`;
  }

  function renderDeal() {
    if (!view) return;
    const d = R.state.deals.find((x) => x.id === R.currentDealId);
    if (!d) {
      view.innerHTML = "";
      return;
    }
    const role = roleOf(d);
    const st = R.STATUS[d.status] || R.STATUS.pending_participant;
    const showInvite = role === "seller" && d.status === "pending_participant";
    view.innerHTML = `
      <div class="deal-top">
        <button class="back-pill" type="button" data-go-home aria-label="${escapeHtml(R.t("deal.back"))}">
          ${ico("chevron-left", "s18")}<span>${R.t("deal.back")}</span>
        </button>
      </div>
      <div class="deal-hero">
        <div class="deal-art">
          ${R.giftArtHtml(d)}
        </div>
        <h2 class="deal-title">${escapeHtml(d.title || R.t("gift.defaultTitle"))}</h2>
      </div>
      <div class="deal-status-card">
        <span class="status-pill" style="color:${st.color}">${ico(st.icon, "s16")}${st.label}</span>
        <span class="deal-created">${R.t("deal.created", { date: escapeHtml(R.formatDealDate(d.createdAt || Date.now())) })}</span>
      </div>
      ${membersCard(d, role)}
      ${showInvite ? inviteCard(d) : ""}
      ${paymentCard(d, role)}
      ${d.status === "cancelled" ? cancelledCard() : ""}
      ${d.status === "disputed" ? disputedCard() : ""}
      ${summaryCard(d)}
      ${guestActionHtml(d, role)}
      ${cancelButtonHtml(d, role)}
    `;
  }

  function launchConfetti() {
    try {
      if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    } catch (err) { /* no-op */ }
    const colors = ["#ffd43b", "#46dfa3", "#7f83ff", "#ff7188", "#7cebff", "#ffffff", "#b388ff"];
    for (let i = 0; i < 30; i++) {
      const p = document.createElement("i");
      p.className = "confetti-piece";
      p.style.background = colors[i % colors.length];
      p.style.width = (5 + Math.random() * 5).toFixed(1) + "px";
      p.style.height = (8 + Math.random() * 8).toFixed(1) + "px";
      if (Math.random() < 0.3) p.style.borderRadius = "50%";
      document.body.appendChild(p);
      const angle = Math.random() * Math.PI * 2;
      const dist = 90 + Math.random() * 230;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist;
      const x2 = (dx * 0.72).toFixed(1);
      const y2 = (dy * 0.5 - 70).toFixed(1);
      const x3 = dx.toFixed(1);
      const y3 = (dy * 0.6 + 240).toFixed(1);
      const r1 = 120 + Math.round(Math.random() * 220);
      const r2 = r1 + 220 + Math.round(Math.random() * 420);
      try {
        const anim = p.animate([
          { transform: "translate(-50%, -50%) rotate(0deg) scale(.4)", opacity: 1 },
          { transform: `translate(calc(-50% + ${x2}px), calc(-50% + ${y2}px)) rotate(${r1}deg) scale(1)`, opacity: 1, offset: 0.55 },
          { transform: `translate(calc(-50% + ${x3}px), calc(-50% + ${y3}px)) rotate(${r2}deg) scale(.85)`, opacity: 0 }
        ], {
          duration: 1200 + Math.random() * 700,
          easing: "cubic-bezier(.16, .7, .4, 1)",
          delay: Math.random() * 110,
          fill: "forwards"
        });
        anim.onfinish = () => p.remove();
        anim.oncancel = () => p.remove();
      } catch (err) {
        p.remove();
      }
      window.setTimeout(() => p.remove(), 2600);
    }
  }

  function completeDeal(d) {
    if (!d || d.status !== "awaiting_receipt") return;
    const sellerIsMe = d.sellerId === R.state.id;
    d.status = "completed";
    d.completedAt = Date.now();
    let msg = R.t("deal.toast.completed");
    if (sellerIsMe) {
      if (d.currency === "stars") {
        R.state.balance.stars = roundMoney(R.state.balance.stars + d.amount);
        msg = R.t("deal.toast.completed.stars", { amount: fmt(d.amount) });
      } else if (d.currency === "gram") {
        R.state.balance.gram = roundMoney(R.state.balance.gram + d.amount);
        msg = R.t("deal.toast.completed.gram", { amount: fmt(d.amount) });
      } else if (d.currency === "card") {
        const cc = d.cardCurrency || "RUB";
        R.state.balance.cards = R.state.balance.cards || {};
        R.state.balance.cards[cc] = roundMoney((R.state.balance.cards[cc] || 0) + d.amount);
        msg = R.t("deal.toast.completed.card", { amount: fmt(d.amount), currency: cc });
      }
    } else if (d.buyerId === R.state.id) {
      msg = R.t("deal.toast.buyerDone");
    }
    R.saveState();
    R.refreshAll();
    if (R.currentDealId === d.id) renderDeal();
    launchConfetti();
    toast(msg);
  }

  function withBuyer(d, id, name) {
    d.buyerId = id;
    d.buyerName = name;
  }

  function handleAction(action) {
    const d = R.state.deals.find((x) => x.id === R.currentDealId);
    if (!d) return;
    const role = roleOf(d);
    const code = normCode(d.code);
    const refresh = () => {
      R.saveState();
      R.refreshAll();
      renderDeal();
    };

    switch (action) {
      case "join": {
        if (role !== "guest" || d.status !== "pending_participant") return;
        withBuyer(d, R.state.id, R.state.profile.name);
        d.status = "awaiting_payment";
        refresh();
        if (typeof R.apiPost === "function") R.apiPost(`/api/deal/${code}/join`, { buyerId: R.state.id, buyerName: R.state.profile.name }).catch(() => {});
        toast("Вы присоединились к сделке. Оплатите её, чтобы продолжить");
        return;
      }
      case "mark-paid": {
        if (role !== "buyer" || d.status !== "awaiting_payment") return;
        d.status = "payment_confirmed";
        d.paidAt = Date.now();
        refresh();
        toast("Оплата подтверждена");
        return;
      }
      case "confirm-transfer": {
        if (role !== "seller" || d.status !== "payment_confirmed") return;
        d.status = "awaiting_receipt";
        d.giftSentAt = Date.now();
        refresh();
        toast("Подарок передан. Ожидаем подтверждение покупателя");
        return;
      }
      case "confirm-receipt": {
        if (role !== "buyer" || d.status !== "awaiting_receipt") return;
        completeDeal(d);
        if (typeof R.apiPost === "function") R.apiPost(`/api/deal/${code}/confirm-receipt`, {}).catch(() => {});
        return;
      }
      case "cancel": {
        if (role === "guest" || !CANCELLABLE.includes(d.status)) return;
        const dealId = d.id;
        R.confirmAction({
          title: "Отменить сделку?",
          text: "Сделка будет закрыта. Подарок останется у продавца, а покупатель не сможет её оплатить.",
          confirmText: "Отменить сделку",
          cancelText: "Назад",
          danger: true,
          onConfirm: () => {
            const cur = R.state.deals.find((x) => x.id === dealId);
            if (!cur || !CANCELLABLE.includes(cur.status)) return;
            cur.status = "cancelled";
            cur.cancelledAt = Date.now();
            R.saveState();
            R.refreshAll();
            if (R.currentDealId === dealId) renderDeal();
            if (typeof R.apiPost === "function") R.apiPost(`/api/deal/${normCode(cur.code)}/cancel`, {}).catch(() => {});
            toast("Сделка отменена");
          }
        });
        return;
      }
      default:
        return;
    }
  }

  function startPoll(code) {
    stopPoll();
    if (typeof R.apiGet !== "function") return;
    const c = normCode(code);
    pollTimer = setInterval(async () => {
      try {
        const remote = await R.apiGet("/api/deal/" + c);
        if (!remote || !remote.code) return;
        const local = R.state.deals.find((x) => normCode(x.code) === normCode(remote.code));
        if (!local) return;
        if (remote.status && remote.status !== local.status) {
          local.status = remote.status;
          if (remote.card_currency) local.cardCurrency = remote.card_currency;
          if (remote.buyer_id) local.buyerId = remote.buyer_id;
          if (remote.buyer_name) local.buyerName = remote.buyer_name;
          R.saveState();
          R.refreshAll();
          if (R.currentDealId === local.id) renderDeal();
        }
      } catch (e) { /* no-op */ }
    }, 5000);
  }
  function stopPoll() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }

  function openDeal(id) {
    const d = R.state.deals.find((x) => x.id === id);
    if (!d) {
      toast("Сделка не найдена");
      return;
    }
    R.currentDealId = id;
    R.closeAllSheets();
    renderDeal();
    R.showView("deal");
    startPoll(d.code);
  }

  if (view) {
    view.addEventListener("click", (event) => {
      if (event.target.closest("[data-go-home]")) {
        stopPoll();
        R.showView("home");
        return;
      }
      const btn = event.target.closest("[data-deal-action]");
      if (!btn) return;
      handleAction(btn.dataset.dealAction);
    });
  }

  R._openDeal = openDeal;
  R.resetDeal = () => {
    stopPoll();
    R.currentDealId = null;
    if (view) view.innerHTML = "";
  };
  R.renderDeal = renderDeal;
  R.stopDealPoll = stopPoll;
})();
