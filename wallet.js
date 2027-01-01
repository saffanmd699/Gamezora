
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
    requestVersion: 0
  };

  const HISTORY_TITLES = {
    all: "Recent Transaction History",
    deposit: "Recent Deposit History",
    withdraw: "Recent Withdraw History",
    game: "Recent Game History"
  };

  function formatBdt(paisa) {
    const num = Number(paisa || 0) / 100;
    return "৳" + num.toFixed(2);
  }

  function getFirebaseAuth() {
    if (
      window.firebase &&
      typeof firebase.auth === "function"
    ) {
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
      return (
        sessionStorage.getItem(LOGIN_SESSION_KEY) === "yes"
      );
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
    const balanceIds = [
      "mainBalance",
      "bonusBalance",
      "pendingBalance",
      "pendingBalanceCard"
    ];

    balanceIds.forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.textContent = "৳0.00";
    });

    const notifBadge = document.getElementById("notifBadge");
    if (notifBadge) notifBadge.textContent = "0";

    state.transactions = [];
    state.loading = false;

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

    return activeBtn &&
      activeBtn.dataset.gzMethod === "nagad"
      ? "nagad"
      : "bkash";
  }

  function syncPaymentNumbersToDom() {
    const method = getActivePaymentMethod();

    const numEl = document.getElementById("gzPaymentNumber");

    const stepNumEl = document.querySelector(
      ".gz-step .step-num-txt"
    );

    const quickLabel = document.querySelector(
      "#quickCopyBtn .copy-label"
    );

    if (numEl) {
      numEl.textContent =
        method === "nagad"
          ? state.nagadNumber
          : state.bkashNumber;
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

    const pendingCardEl = document.getElementById(
      "pendingBalanceCard"
    );

    const notifBadge = document.getElementById("notifBadge");

    const mainPaisa =
      wallet.available_balance_paisa ??
      wallet.main_balance_paisa ??
      wallet.balance_paisa ??
      0;

    const bonusPaisa =
      wallet.bonus_balance_paisa ?? 0;

    const pendingPaisa =
      wallet.pending_balance_paisa ?? 0;

    if (mainEl) {
      mainEl.textContent = formatBdt(mainPaisa);
    }

    if (bonusEl) {
      bonusEl.textContent = formatBdt(bonusPaisa);
    }

    if (pendingEl) {
      pendingEl.textContent = formatBdt(pendingPaisa);
    }

    if (pendingCardEl) {
      pendingCardEl.textContent = formatBdt(pendingPaisa);
    }

    const bkash =
      data.bkashNumber ||
      data.bkash_number ||
      wallet.bkash_number;

    const nagad =
      data.nagadNumber ||
      data.nagad_number ||
      wallet.nagad_number;

    if (bkash) {
      state.bkashNumber = String(bkash).trim();
    }

    if (nagad) {
      state.nagadNumber = String(nagad).trim();
    }

    if (
      typeof data.unreadNotifications === "number" &&
      notifBadge
    ) {
      notifBadge.textContent =
        String(data.unreadNotifications);
    }

    if (Array.isArray(data.transactions)) {
      state.transactions = data.transactions;
      renderHistory();
    }

    syncPaymentNumbersToDom();
  }

  function renderHistory() {
    const listEl = document.getElementById(
      "depositHistoryList"
    );

    const countEl = document.getElementById(
      "depositHistoryCount"
    );

    const titleEl = document.getElementById(
      "historySectionTitle"
    );

    if (titleEl) {
      titleEl.textContent =
        HISTORY_TITLES[state.historyType] ||
        HISTORY_TITLES.all;
    }

    const filtered = state.transactions.filter(function (tx) {
      if (!tx) return false;

      if (state.historyType === "all") return true;

      const t = String(
        tx.type || tx.category || ""
      ).toLowerCase();

      return t.includes(state.historyType);
    });

    if (countEl) {
      countEl.textContent = String(filtered.length);
    }

    if (!listEl) return;

    if (!filtered.length) {
      listEl.innerHTML =
        '<div class="empty">' +
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
        '<rect x="4" y="4" width="16" height="16" rx="3" stroke="#E2F3ED" stroke-width="2"/>' +
        '<path d="M8 9H16M8 13H16M8 17H13" stroke="#E2F3ED" stroke-width="2" stroke-linecap="round"/>' +
        "</svg>" +
        "<span>No history records yet.</span>" +
        "</div>";

      return;
    }

    listEl.innerHTML = filtered
      .slice(0, 20)
      .map(function (tx) {
        const status = String(
          tx.status || "pending"
        ).toLowerCase();

        const statusClass =
          status === "approved" ||
          status === "completed" ||
          status === "success"
            ? "approved"
            : status === "rejected" ||
              status === "failed"
            ? "rejected"
            : "pending";

        const label = escapeHtml(
          String(tx.type || "Transaction").toUpperCase()
        );

        const method =
          tx.payment_method ||
          tx.paymentMethod ||
          "";

        const amt =
          tx.amount_paisa != null
            ? formatBdt(tx.amount_paisa)
            : "৳" +
              Number(tx.amount || 0).toFixed(2);

        const trx =
          tx.trx_id ||
          tx.trxId ||
          tx.reference ||
          "";

        return (
          '<div class="gz-history-item">' +
          "<div>" +
          "<strong>" +
          label +
          (method
            ? " (" +
              escapeHtml(String(method).toUpperCase()) +
              ")"
            : "") +
          "</strong>" +
          (trx
            ? '<div style="font-size:10.5px;opacity:.85;">TrxID: ' +
              escapeHtml(String(trx)) +
              "</div>"
            : "") +
          '<span class="gz-status ' +
          escapeHtml(statusClass) +
          '">' +
          escapeHtml(status) +
          "</span>" +
          "</div>" +
          '<div style="font-weight:900;color:#fff0a8;">' +
          escapeHtml(amt) +
          "</div>" +
          "</div>"
        );
      })
      .join("");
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
          new CustomEvent("gz:wallet-loaded", {
            detail: data
          })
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

    if (
      !apiObj ||
      typeof apiObj.requestWithdraw !== "function"
    ) {
      showModalMessage("Wallet API পাওয়া যাচ্ছে না।");
      return;
    }

    const amountEl = document.getElementById("wdAmount");
    const phoneEl = document.getElementById("wdBkash");
    const passEl = document.getElementById("wdPassword");

    const amountBdt = Number(
      amountEl ? amountEl.value : 0
    );

    const phoneDigits = String(
      phoneEl ? phoneEl.value : ""
    ).replace(/\D/g, "");

    const password = String(
      passEl ? passEl.value : ""
    );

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

      if (
        !isAuthenticated() ||
        state.currentUid !== submitUid
      ) {
        return;
      }

      if (res && res.success === false) {
        showModalMessage(
          res.message || "উইথড্রো ব্যর্থ হয়েছে।"
        );
        return;
      }

      showModalMessage(
        (res && res.message) ||
        "উইথড্রো অনুরোধ জমা হয়েছে।"
      );

      if (passEl) passEl.value = "";

      if (
        res &&
        (res.wallet || res.available_balance_paisa != null)
      ) {
        updateWalletUI(res);
      }

      await refreshWallet(true);
    } catch (err) {
      if (isAuthenticated()) {
        showModalMessage(
          (err && err.message) ||
          "উইথড্রো ব্যর্থ হয়েছে।"
        );
      }
    } finally {
      state.submittingWithdraw = false;

      if (btn) {
        btn.disabled = false;
        btn.textContent =
          origText || "SUBMIT WITHDRAW";
      }
    }
  }

  document.addEventListener("click", async function (e) {
    const target = e.target;

    if (
      !target ||
      typeof target.closest !== "function"
    ) {
      return;
    }

    const withdrawSubmitBtn =
      target.closest("#submitWithdraw");

    if (withdrawSubmitBtn) {
      e.preventDefault();
      await handleWithdrawSubmit(withdrawSubmitBtn);
      return;
    }

    const chipBtn = target.closest(
      "#withdrawForm .gz-chip[data-amt]"
    );

    if (chipBtn) {
      const amtInput =
        document.getElementById("wdAmount");

      if (amtInput) {
        amtInput.value = chipBtn.dataset.amt || "";
      }

      document.querySelectorAll(
        "#withdrawForm .gz-chip"
      ).forEach(function (c) {
        c.classList.toggle(
          "is-active",
          c === chipBtn
        );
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

    if (
      target.closest(
        "#closeWalletModal, #withdrawCloseBtn"
      )
    ) {
      e.preventDefault();
      closeModal();
      return;
    }

    const copyBtn = target.closest(
      "#gzCopyNumber, #copyBkashBtn, #quickCopyBtn"
    );

    if (copyBtn) {
      const isQuick = Boolean(
        target.closest("#quickCopyBtn")
      );

      const method = getActivePaymentMethod();

      const isNagad =
        !isQuick && method === "nagad";

      const numberToCopy = isNagad
        ? state.nagadNumber
        : state.bkashNumber;

      const label = isNagad ? "Nagad" : "bKash";

      try {
        await copyText(numberToCopy);

        const depMsg = document.getElementById(
          "gzDepositMessage"
        );

        if (depMsg && !isQuick) {
          depMsg.textContent =
            label + " নম্বর কপি হয়েছে।";
        } else {
          showModalMessage(
            label +
            " নম্বর কপি হয়েছে: " +
            numberToCopy
          );
        }
      } catch (_) {
        showModalMessage(
          "নম্বরটি কপি করুন: " + numberToCopy
        );
      }

      return;
    }

    const histCard = target.closest(
      ".gz-hist-card[data-history-type]"
    );

    if (histCard) {
      document.querySelectorAll(
        ".gz-hist-card"
      ).forEach(function (c) {
        c.classList.toggle(
          "is-active",
          c === histCard
        );
      });

      state.historyType =
        histCard.dataset.historyType || "all";

      renderHistory();
      return;
    }

    if (
      target.closest(
        "#depositForm [data-gz-method]"
      )
    ) {
      setTimeout(syncPaymentNumbersToDom, 0);
    }
  });

  document.addEventListener("click", function (e) {
    const modal =
      document.getElementById("walletModal");

    if (modal && e.target === modal) {
      closeModal();
    }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      closeModal();
    }
  });

  document.addEventListener(
    "gz:wallet-sync",
    function (e) {
      if (!isAuthenticated()) {
        clearWalletForLoggedOutUser();
        return;
      }

      if (e && e.detail) {
        updateWalletUI(e.detail);
      }
    }
  );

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

      // Firebase-এর পুরোনো সেশন একা Wallet খুলতে পারবে না
      if (!user || !hasExplicitLogin()) {
        state.currentUid = null;

        clearWalletForLoggedOutUser();
        closeModal();

        return;
      }

      state.currentUid = user.uid;

      // পুরোনো ডেটা মুছে বর্তমান ইউজারের Wallet লোড
      clearWalletForLoggedOutUser();
      refreshWallet(true);
    });
  }

  syncPaymentNumbersToDom();

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      initializeWalletAuth
    );
  } else {
    initializeWalletAuth();
  }

})();
