
(function () {
  "use strict";

  const LOGIN_SESSION_KEY = "gz_login_completed";

  const state = {
    historyType: "all",
    transactions: [],
    bkashNumber: "01354055665",
    nagadNumber: "01812986899",
    loading: false,
    submittingWithdraw: false,
    authReady: false,
    currentUid: null,
    requestVersion: 0,
    historyExpanded: false
  };

  const HISTORY_TITLES = {
    all: "All Transactions",
    transaction: "All Transactions",
    transactions: "All Transactions",
    deposit: "Deposit History",
    withdraw: "Withdraw History",
    game: "Game History"
  };

  function formatBdt(paisa) {
    return "৳" + (Number(paisa || 0) / 100).toFixed(2);
  }

  function getFirebaseAuth() {
    if (window.firebase && typeof firebase.auth === "function") {
      return firebase.auth();
    }
    return window.auth || null;
  }

  function getCurrentUser() {
    const auth = getFirebaseAuth();
    return auth ? auth.currentUser : null;
  }

  function hasExplicitLogin() {
    try {
      return sessionStorage.getItem(LOGIN_SESSION_KEY) === "yes";
    } catch (error) {
      return false;
    }
  }

  function isAuthenticated() {
    const user = getCurrentUser();

    return Boolean(
      hasExplicitLogin() &&
      state.authReady &&
      state.currentUid &&
      user &&
      user.uid === state.currentUid
    );
  }

  function clearWalletForLoggedOutUser() {
    [
      "mainBalance",
      "bonusBalance",
      "pendingBalance",
      "pendingBalanceCard"
    ].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.textContent = "৳0.00";
    });

    const notifBadge = document.getElementById("notifBadge");
    if (notifBadge) notifBadge.textContent = "0";

    state.transactions = [];
    state.loading = false;
    state.historyExpanded = false;

    closeHistoryView();
    renderHistory();
  }

  function showModalMessage(msg) {
    const el = document.getElementById("walletModalMsg");
    if (el) el.textContent = msg || "";
  }

  function openModal(mode) {
    if (!isAuthenticated()) {
      showModalMessage("প্রথমে লগইন করুন।");
      return;
    }

    const modal = document.getElementById("walletModal");
    const depositForm = document.getElementById("depositForm");
    const withdrawForm = document.getElementById("withdrawForm");
    const titleEl = document.getElementById("walletModalTitle");
    const depMsg = document.getElementById("gzDepositMessage");

    showModalMessage("");
    if (depMsg) depMsg.textContent = "";

    if (depositForm) {
      depositForm.style.display =
        mode === "deposit" ? "block" : "none";
    }

    if (withdrawForm) {
      withdrawForm.style.display =
        mode === "withdraw" ? "block" : "none";
    }

    if (titleEl) {
      titleEl.textContent =
        mode === "withdraw" ? "WITHDRAW" : "DEPOSIT";
    }

    if (modal) modal.style.display = "flex";
  }

  function closeModal() {
    const modal = document.getElementById("walletModal");
    const depositForm = document.getElementById("depositForm");
    const withdrawForm = document.getElementById("withdrawForm");
    const depMsg = document.getElementById("gzDepositMessage");

    if (modal) modal.style.display = "none";
    if (depositForm) depositForm.style.display = "none";
    if (withdrawForm) withdrawForm.style.display = "none";
    if (depMsg) depMsg.textContent = "";

    showModalMessage("");
  }

  async function copyText(text) {
    const val = String(text || "").trim();
    if (!val) throw new Error("Empty text");

    if (
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      await navigator.clipboard.writeText(val);
      return;
    }

    const ta = document.createElement("textarea");
    ta.value = val;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";

    document.body.appendChild(ta);
    ta.select();

    const ok = document.execCommand("copy");
    document.body.removeChild(ta);

    if (!ok) throw new Error("Copy failed");
  }

  function getActivePaymentMethod() {
    const activeBtn = document.querySelector(
      "#depositForm [data-gz-method].active"
    );

    return activeBtn && activeBtn.dataset.gzMethod === "nagad"
      ? "nagad"
      : "bkash";
  }

  function syncPaymentNumbersToDom() {
    const method = getActivePaymentMethod();

    const numEl = document.getElementById("gzPaymentNumber");
    const stepNumEl = document.querySelector(".gz-step .step-num-txt");
    const quickLabel = document.querySelector("#quickCopyBtn .copy-label");

    if (numEl) {
      numEl.textContent =
        method === "nagad" ? state.nagadNumber : state.bkashNumber;
    }

    if (stepNumEl) {
      stepNumEl.textContent = state.bkashNumber;
    }

    if (quickLabel) {
      quickLabel.textContent =
        method === "nagad" ? "Copy Nagad" : "Copy bKash";
    }
  }

  function escapeHtml(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Normalize history category names.
  function getTransactionType(tx) {
    return String(
      tx.type ||
      tx.category ||
      tx.transaction_type ||
      tx.transactionType ||
      tx.kind ||
      tx.direction ||
      ""
    ).toLowerCase().trim();
  }

  // Filter history for the selected category.
  function getFilteredTransactions() {
    return state.transactions.filter(function (tx) {
      if (!tx) return false;

      const selected = state.historyType;
      const type = getTransactionType(tx);

      // All Transactions: show every record.
      if (
        selected === "all" ||
        selected === "transaction" ||
        selected === "transactions"
      ) {
        return true;
      }

      // Game History.
      if (selected === "game") {
        return (
          type.includes("game") ||
          type.includes("bet") ||
          type.includes("win") ||
          type.includes("loss") ||
          type.includes("spin") ||
          type.includes("lottery")
        );
      }

      // Deposit History.
      if (selected === "deposit") {
        return (
          type.includes("deposit") ||
          type.includes("topup") ||
          type.includes("top_up")
        );
      }

      // Withdraw History.
      if (selected === "withdraw") {
        return (
          type.includes("withdraw") ||
          type.includes("withdrawal")
        );
      }

      return false;
    });
  }

  function getTransactionHtml(tx) {
    const status = String(tx.status || "pending").toLowerCase();

    const statusClass =
      status === "approved" ||
      status === "completed" ||
      status === "success"
        ? "approved"
        : status === "rejected" || status === "failed"
        ? "rejected"
        : "pending";

    const label = escapeHtml(
      String(
        tx.type ||
        tx.category ||
        tx.transaction_type ||
        "Transaction"
      ).toUpperCase()
    );

    const method = tx.payment_method || tx.paymentMethod || "";

    const amount =
      tx.amount_paisa != null
        ? formatBdt(tx.amount_paisa)
        : "৳" + Number(tx.amount || 0).toFixed(2);

    const trx =
      tx.trx_id ||
      tx.trxId ||
      tx.reference ||
      tx.reference_id ||
      "";

    return (
      '<div class="gz-history-item">' +
        "<div>" +
          "<strong>" + label +
            (method
              ? " (" + escapeHtml(String(method).toUpperCase()) + ")"
              : "") +
          "</strong>" +
          (trx
            ? '<div style="font-size:10.5px;opacity:.85;">TrxID: ' +
                escapeHtml(String(trx)) +
              "</div>"
            : "") +
          '<span class="gz-status ' + statusClass + '">' +
            escapeHtml(status) +
          "</span>" +
        "</div>" +
        '<div style="font-weight:900;color:#fff0a8;">' +
          escapeHtml(amount) +
        "</div>" +
      "</div>"
    );
  }

  function emptyHistoryHtml() {
    return (
      '<div class="empty">' +
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
          '<rect x="4" y="4" width="16" height="16" rx="3" stroke="#E2F3ED" stroke-width="2"/>' +
          '<path d="M8 9H16M8 13H16M8 17H13" stroke="#E2F3ED" stroke-width="2" stroke-linecap="round"/>' +
        "</svg>" +
        "<span>No history records yet.</span>" +
      "</div>"
    );
  }

  // Main wallet history: initially show one record.
  function renderHistory() {
    const listEl = document.getElementById("depositHistoryList");
    const countEl = document.getElementById("depositHistoryCount");
    const titleEl = document.getElementById("historySectionTitle");

    const filtered = getFilteredTransactions();

    if (titleEl) {
      titleEl.textContent =
        HISTORY_TITLES[state.historyType] || HISTORY_TITLES.all;
    }

    if (countEl) {
      countEl.textContent = String(filtered.length);
    }

    if (!listEl) return;

    if (!filtered.length) {
      listEl.innerHTML = emptyHistoryHtml();
      return;
    }

    listEl.innerHTML = filtered
      .slice(0, 1)
      .map(getTransactionHtml)
      .join("");
  }

  // Create the separate full history screen.
  function ensureHistoryView() {
    let view = document.getElementById("gzHistoryFullView");
    if (view) return view;

    view = document.createElement("section");
    view.id = "gzHistoryFullView";

    view.style.cssText = [
      "position:fixed",
      "inset:0",
      "z-index:9998",
      "display:none",
      "overflow-y:auto",
      "background:#071d18",
      "color:#ffffff",
      "padding:0 14px 35px",
      "box-sizing:border-box",
      "font-family:inherit"
    ].join(";");

    view.innerHTML =
      '<div style="position:sticky;top:0;z-index:2;background:#0b3027;border-bottom:1px solid rgba(244,203,72,.35);padding:15px 0;display:flex;align-items:center;gap:12px;">' +
        '<button type="button" id="gzHistoryBack" style="width:42px;height:40px;border:1px solid rgba(244,203,72,.5);border-radius:10px;background:#123e32;color:#fff;font-size:23px;cursor:pointer;">‹</button>' +
        '<div style="flex:1;min-width:0;">' +
          '<div id="gzHistoryViewTitle" style="font-size:18px;font-weight:900;color:#fff0a8;">All Transactions</div>' +
          '<div style="font-size:11px;color:#b9d5ca;margin-top:3px;">Your wallet activity</div>' +
        "</div>" +
        '<div id="gzHistoryViewCount" style="min-width:32px;text-align:center;padding:7px 10px;border-radius:20px;background:#f4cb48;color:#18271e;font-size:12px;font-weight:900;">0</div>' +
      "</div>" +

      // Show More button is ABOVE the history list.
      '<button type="button" id="gzHistoryToggle" style="display:none;width:100%;margin-top:15px;padding:13px;border:1px solid rgba(244,203,72,.65);border-radius:10px;background:linear-gradient(135deg,#f4cb48,#d99a19);color:#17251d;font-weight:900;font-size:14px;cursor:pointer;">Show More</button>' +

      '<div id="gzHistoryFullList" style="padding-top:16px;"></div>';

    document.body.appendChild(view);
    return view;
  }

  function openHistoryView(type) {
    // Map Transaction card aliases to All Transactions.
    if (
      type === "transaction" ||
      type === "transactions"
    ) {
      type = "all";
    }

    state.historyType = type || "all";
    state.historyExpanded = false;

    const view = ensureHistoryView();

    view.style.display = "block";
    document.body.style.overflow = "hidden";

    document.querySelectorAll(".gz-hist-card").forEach(function (card) {
      const cardType = card.dataset.historyType;

      card.classList.toggle(
        "is-active",
        cardType === state.historyType ||
        (
          state.historyType === "all" &&
          (
            cardType === "transaction" ||
            cardType === "transactions"
          )
        )
      );
    });

    renderFullHistory();
  }

  function closeHistoryView() {
    const view = document.getElementById("gzHistoryFullView");

    if (view) view.style.display = "none";

    document.body.style.overflow = "";
    state.historyExpanded = false;
  }

  // Full history: one record first, then Show More / Show Less.
  function renderFullHistory() {
    const view = ensureHistoryView();

    const titleEl = view.querySelector("#gzHistoryViewTitle");
    const countEl = view.querySelector("#gzHistoryViewCount");
    const listEl = view.querySelector("#gzHistoryFullList");
    const toggleBtn = view.querySelector("#gzHistoryToggle");

    const filtered = getFilteredTransactions();

    if (titleEl) {
      titleEl.textContent =
        HISTORY_TITLES[state.historyType] || HISTORY_TITLES.all;
    }

    if (countEl) {
      countEl.textContent = String(filtered.length);
    }

    if (!listEl) return;

    if (!filtered.length) {
      listEl.innerHTML = emptyHistoryHtml();

      if (toggleBtn) {
        toggleBtn.style.display = "none";
      }

      return;
    }

    const visible = state.historyExpanded
      ? filtered
      : filtered.slice(0, 1);

    listEl.innerHTML = visible
      .map(getTransactionHtml)
      .join("");

    if (toggleBtn) {
      if (filtered.length > 1) {
        toggleBtn.style.display = "block";
        toggleBtn.textContent = state.historyExpanded
          ? "Show Less"
          : "Show More";
      } else {
        toggleBtn.style.display = "none";
      }
    }
  }

  function updateWalletUI(data) {
    if (!isAuthenticated()) {
      clearWalletForLoggedOutUser();
      return;
    }

    if (!data || typeof data !== "object") return;

    const wallet = data.wallet || data;

    const mainEl = document.getElementById("mainBalance");
    const bonusEl = document.getElementById("bonusBalance");
    const pendingEl = document.getElementById("pendingBalance");
    const pendingCardEl = document.getElementById("pendingBalanceCard");
    const notifBadge = document.getElementById("notifBadge");

    const mainPaisa =
      wallet.available_balance_paisa ??
      wallet.main_balance_paisa ??
      wallet.balance_paisa ??
      0;

    const bonusPaisa = wallet.bonus_balance_paisa ?? 0;
    const pendingPaisa = wallet.pending_balance_paisa ?? 0;

    if (mainEl) mainEl.textContent = formatBdt(mainPaisa);
    if (bonusEl) bonusEl.textContent = formatBdt(bonusPaisa);
    if (pendingEl) pendingEl.textContent = formatBdt(pendingPaisa);
    if (pendingCardEl) pendingCardEl.textContent = formatBdt(pendingPaisa);

    const bkash =
      data.bkashNumber ||
      data.bkash_number ||
      wallet.bkash_number;

    const nagad =
      data.nagadNumber ||
      data.nagad_number ||
      wallet.nagad_number;

    if (bkash) state.bkashNumber = String(bkash).trim();
    if (nagad) state.nagadNumber = String(nagad).trim();

    if (typeof data.unreadNotifications === "number" && notifBadge) {
      notifBadge.textContent = String(data.unreadNotifications);
    }

    if (Array.isArray(data.transactions)) {
      state.transactions = data.transactions;

      renderHistory();

      const view = document.getElementById("gzHistoryFullView");

      if (view && view.style.display !== "none") {
        renderFullHistory();
      }
    }

    syncPaymentNumbersToDom();
  }

  function getWalletApi() {
    return (
      window.api ||
      window.GameZoraWalletAPI ||
      window.WalletAPI ||
      null
    );
  }

  async function refreshWallet(force) {
    if (!isAuthenticated()) {
      clearWalletForLoggedOutUser();
      return;
    }

    if (state.loading && !force) return;

    const userAtStart = state.currentUid;
    const requestId = ++state.requestVersion;
    const apiObj = getWalletApi();

    if (!apiObj) {
      console.warn("Wallet API is not available.");
      return;
    }

    const fetcher =
      typeof apiObj.getWalletSummary === "function"
        ? apiObj.getWalletSummary.bind(apiObj)
        : typeof apiObj.getWallet === "function"
        ? apiObj.getWallet.bind(apiObj)
        : null;

    if (!fetcher) return;

    state.loading = true;

    try {
      const data = await fetcher();

      if (
        requestId !== state.requestVersion ||
        !isAuthenticated() ||
        state.currentUid !== userAtStart
      ) {
        return;
      }

      if (data) {
        updateWalletUI(data);

        document.dispatchEvent(
          new CustomEvent("gz:wallet-loaded", { detail: data })
        );
      }
    } catch (err) {
      console.warn("Wallet refresh failed:", err);

      if (
        requestId === state.requestVersion &&
        !isAuthenticated()
      ) {
        clearWalletForLoggedOutUser();
      }
    } finally {
      if (requestId === state.requestVersion) {
        state.loading = false;
      }
    }
  }

  function createIdempotencyKey() {
    return (
      "wd_" +
      Date.now() +
      "_" +
      Math.random().toString(36).slice(2, 10)
    );
  }

  async function handleWithdrawSubmit(btn) {
    if (!isAuthenticated()) {
      showModalMessage("প্রথমে লগইন করুন।");
      return;
    }

    if (state.submittingWithdraw) return;

    const apiObj = getWalletApi();

    if (!apiObj || typeof apiObj.requestWithdraw !== "function") {
      showModalMessage("Wallet API পাওয়া যাচ্ছে না।");
      return;
    }

    const amountEl = document.getElementById("wdAmount");
    const phoneEl = document.getElementById("wdBkash");
    const passEl = document.getElementById("wdPassword");

    const amountBdt = Number(amountEl ? amountEl.value : 0);
    const phoneDigits = String(phoneEl ? phoneEl.value : "").replace(/\D/g, "");
    const password = String(passEl ? passEl.value : "");

    if (!Number.isFinite(amountBdt) || amountBdt <= 0) {
      showModalMessage("সঠিক অ্যামাউন্ট দিন।");
      return;
    }

    if (!/^1\d{9}$/.test(phoneDigits)) {
      showModalMessage("সঠিক ১০ ডিজিটের নম্বর দিন।");
      return;
    }

    if (!password) {
      showModalMessage("অ্যাকাউন্ট পাসওয়ার্ড দিন।");
      return;
    }

    const submitUid = state.currentUid;
    state.submittingWithdraw = true;

    const origText = btn ? btn.textContent : "";

    if (btn) {
      btn.disabled = true;
      btn.textContent = "SUBMITTING...";
    }

    showModalMessage("সাবমিট হচ্ছে...");

    try {
      const idempotencyKey = createIdempotencyKey();

      const res = await apiObj.requestWithdraw({
        payment_method: "bkash",
        paymentMethod: "bkash",
        amount: amountBdt,
        amount_paisa: Math.round(amountBdt * 100),
        account_number: "0" + phoneDigits,
        phone: "0" + phoneDigits,
        password: password,
        idempotencyKey: idempotencyKey
      });

      if (!isAuthenticated() || state.currentUid !== submitUid) {
        return;
      }

      if (res && res.success === false) {
        showModalMessage(res.message || "উইথড্রো ব্যর্থ হয়েছে।");
        return;
      }

      showModalMessage(
        (res && res.message) || "উইথড্রো অনুরোধ জমা হয়েছে।"
      );

      if (passEl) passEl.value = "";

      if (res && (res.wallet || res.available_balance_paisa != null)) {
        updateWalletUI(res);
      }

      await refreshWallet(true);
    } catch (err) {
      if (isAuthenticated()) {
        showModalMessage(
          (err && err.message) || "উইথড্রো ব্যর্থ হয়েছে।"
        );
      }
    } finally {
      state.submittingWithdraw = false;

      if (btn) {
        btn.disabled = false;
        btn.textContent = origText || "SUBMIT WITHDRAW";
      }
    }
  }

  document.addEventListener("click", async function (e) {
    const target = e.target;

    if (!target || typeof target.closest !== "function") return;

    if (target.closest("#gzHistoryBack")) {
      e.preventDefault();
      closeHistoryView();
      return;
    }

    if (target.closest("#gzHistoryToggle")) {
      e.preventDefault();

      state.historyExpanded = !state.historyExpanded;

      renderFullHistory();
      return;
    }

    const withdrawSubmitBtn = target.closest("#submitWithdraw");

    if (withdrawSubmitBtn) {
      e.preventDefault();
      await handleWithdrawSubmit(withdrawSubmitBtn);
      return;
    }

    const chipBtn = target.closest("#withdrawForm .gz-chip[data-amt]");

    if (chipBtn) {
      const amtInput = document.getElementById("wdAmount");

      if (amtInput) amtInput.value = chipBtn.dataset.amt || "";

      document.querySelectorAll("#withdrawForm .gz-chip").forEach(function (c) {
        c.classList.toggle("is-active", c === chipBtn);
      });

      return;
    }

    if (target.closest("#depositBtn")) {
      e.preventDefault();
      openModal("deposit");
      return;
    }

    if (target.closest("#withdrawBtn")) {
      e.preventDefault();
      openModal("withdraw");
      return;
    }

    if (target.closest("#closeWalletModal, #withdrawCloseBtn")) {
      e.preventDefault();
      closeModal();
      return;
    }

    const copyBtn = target.closest(
      "#gzCopyNumber, #copyBkashBtn, #quickCopyBtn"
    );

    if (copyBtn) {
      const isQuick = Boolean(target.closest("#quickCopyBtn"));
      const method = getActivePaymentMethod();
      const isNagad = !isQuick && method === "nagad";

      const numberToCopy = isNagad
        ? state.nagadNumber
        : state.bkashNumber;

      const label = isNagad ? "Nagad" : "bKash";

      try {
        await copyText(numberToCopy);

        const depMsg = document.getElementById("gzDepositMessage");

        if (depMsg && !isQuick) {
          depMsg.textContent = label + " নম্বর কপি হয়েছে।";
        } else {
          showModalMessage(label + " নম্বর কপি হয়েছে: " + numberToCopy);
        }
      } catch (_) {
        showModalMessage("নম্বরটি কপি করুন: " + numberToCopy);
      }

      return;
    }

    const histCard = target.closest(".gz-hist-card[data-history-type]");

    if (histCard) {
      e.preventDefault();

      if (!isAuthenticated()) {
        showModalMessage("প্রথমে লগইন করুন।");
        return;
      }

      openHistoryView(histCard.dataset.historyType || "all");
      return;
    }

    if (target.closest("#depositForm [data-gz-method]")) {
      setTimeout(syncPaymentNumbersToDom, 0);
    }
  });

  document.addEventListener("click", function (e) {
    const modal = document.getElementById("walletModal");

    if (modal && e.target === modal) {
      closeModal();
    }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      closeModal();
      closeHistoryView();
    }
  });

  document.addEventListener("gz:wallet-sync", function (e) {
    if (!isAuthenticated()) {
      clearWalletForLoggedOutUser();
      return;
    }

    if (e && e.detail) {
      updateWalletUI(e.detail);
    }
  });

  function initializeWalletAuth() {
    const auth = getFirebaseAuth();

    if (!auth || typeof auth.onAuthStateChanged !== "function") {
      state.authReady = true;
      state.currentUid = null;
      state.requestVersion++;

      clearWalletForLoggedOutUser();
      closeModal();

      console.error(
        "Firebase Auth is not available. Wallet remains cleared."
      );

      return;
    }

    auth.onAuthStateChanged(function (user) {
      state.authReady = true;
      state.requestVersion++;
      state.loading = false;

      if (!user || !hasExplicitLogin()) {
        state.currentUid = null;
        clearWalletForLoggedOutUser();
        closeModal();
        return;
      }

      state.currentUid = user.uid;

      clearWalletForLoggedOutUser();
      refreshWallet(true);
    });
  }

  syncPaymentNumbersToDom();

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeWalletAuth);
  } else {
    initializeWalletAuth();
  }

})();
