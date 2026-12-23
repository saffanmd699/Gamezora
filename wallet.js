(function () {
  "use strict";

  function getApi() {
    return window.GameZoraWalletAPI || window.WalletAPI || null;
  }

  const balanceEl = document.querySelector(".wallet-card h1");
  const statusEl = document.querySelector(".balance-status");

  let modal, modalTitle, closeModalBtn, depositBtn, withdrawBtn;
  let depositForm, withdrawForm, adminBkashEl, modalMsg;
  let depAmount, depSender, depTrx, submitDeposit;
  let wdAmount, wdBkash, submitWithdraw;
  let uiBound = false;

  let loginModal, loginEmail, loginPassword, loginSubmit, loginMsg;
  let authSignOutBusy = false;

  function setModalMsg(text) {
    if (modalMsg) modalMsg.textContent = text || "";
  }

  function showMessage(message) {
    if (statusEl) statusEl.textContent = message;
  }

  function showBalance(wallet) {
    if (!balanceEl) return;
    const amount =
      wallet.availableBalance !== undefined
        ? Number(wallet.availableBalance || 0)
        : Number(wallet.available_balance_paisa || 0) / 100;

    balanceEl.textContent = "৳ " + amount.toFixed(2);
  }

  function getTransactionsTarget() {
    const sections = document.querySelectorAll(".section");
    for (const section of sections) {
      const heading = section.querySelector("h3");
      if (heading && heading.textContent.trim() === "Recent Transactions") {
        return section.querySelector(".empty, .tx-list");
      }
    }
    return null;
  }

  function showTransactions(transactions) {
    const target = getTransactionsTarget();
    if (!target) return;

    target.replaceChildren();

    if (!Array.isArray(transactions) || transactions.length === 0) {
      target.className = "empty";
      target.textContent = "No transaction records available.";
      return;
    }

    target.className = "tx-list";

    transactions.forEach(function (item) {
      const card = document.createElement("div");
      card.className = "transaction-item";
      card.style.cssText =
        "display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid #e5e7eb;";

      const left = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = item.description || item.type || "Transaction";

      const date = document.createElement("small");
      date.style.cssText = "display:block;color:#6b7280;font-size:12px;";
      const parsedDate = item.created_at ? new Date(item.created_at) : null;
      date.textContent =
        parsedDate && !isNaN(parsedDate.getTime())
          ? parsedDate.toLocaleString()
          : "Date unavailable";

      left.append(title, date);

      const paisa = Number(item.amount_paisa || 0);
      const amount = document.createElement("span");
      amount.style.fontWeight = "700";
      amount.textContent = (paisa >= 0 ? "+" : "") + "৳ " + (paisa / 100).toFixed(2);

      card.append(left, amount);
      target.appendChild(card);
    });
  }

  function ensureLoginModal() {
    if (loginModal) return;

    loginModal = document.createElement("div");
    loginModal.id = "walletLoginModal";
    loginModal.style.cssText =
      "display:none;position:fixed;inset:0;background:rgba(0,0,0,.6);align-items:center;justify-content:center;padding:16px;z-index:1000;";

    const box = document.createElement("div");
    box.style.cssText =
      "background:#fff;color:#111827;width:100%;max-width:380px;border-radius:16px;padding:18px;";

    const heading = document.createElement("h3");
    heading.textContent = "Login to GameZora";
    heading.style.cssText = "margin:0 0 10px;font-size:20px;";

    const emailInput = document.createElement("input");
    emailInput.id = "wlEmail";
    emailInput.type = "email";
    emailInput.placeholder = "Email";
    emailInput.style.cssText =
      "width:100%;padding:10px;margin-bottom:8px;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box;";

    const passInput = document.createElement("input");
    passInput.id = "wlPassword";
    passInput.type = "password";
    passInput.placeholder = "Password";
    passInput.style.cssText =
      "width:100%;padding:10px;margin-bottom:12px;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box;";

    const submitBtn = document.createElement("button");
    submitBtn.id = "wlSubmit";
    submitBtn.type = "button";
    submitBtn.textContent = "Login";
    submitBtn.style.cssText =
      "width:100%;padding:11px;border:0;border-radius:8px;background:#174A50;color:#fff;font-weight:700;cursor:pointer;";

    const msgEl = document.createElement("p");
    msgEl.id = "wlMsg";
    msgEl.style.cssText = "margin:10px 0 0;font-size:13px;color:#b91c1c;";

    box.append(heading, emailInput, passInput, submitBtn, msgEl);
    loginModal.appendChild(box);
    document.body.appendChild(loginModal);

    loginEmail = emailInput;
    loginPassword = passInput;
    loginSubmit = submitBtn;
    loginMsg = msgEl;

    loginSubmit.addEventListener("click", async function () {
      loginMsg.textContent = "";
      loginSubmit.disabled = true;
      try {
        await firebase
          .auth()
          .signInWithEmailAndPassword(loginEmail.value.trim(), loginPassword.value);
      } catch (err) {
        loginMsg.textContent = (err && err.message) || "Login failed.";
      } finally {
        loginSubmit.disabled = false;
      }
    });
  }

  function showLoginModal(message) {
    ensureLoginModal();
    if (loginMsg) loginMsg.textContent = message || "";
    loginModal.style.display = "flex";
  }

  function hideLoginModal() {
    if (loginModal) loginModal.style.display = "none";
  }

  function openModal(mode) {
    if (!modal) return;
    setModalMsg("");
    modal.style.display = "flex";

    if (mode === "deposit") {
      if (modalTitle) modalTitle.textContent = "Deposit";
      if (depositForm) depositForm.style.display = "block";
      if (withdrawForm) withdrawForm.style.display = "none";
      loadBkashNumber();
    } else {
      if (modalTitle) modalTitle.textContent = "Withdraw";
      if (depositForm) depositForm.style.display = "none";
      if (withdrawForm) withdrawForm.style.display = "block";
    }
  }

  function closeModal() {
    if (modal) modal.style.display = "none";
  }

  async function loadBkashNumber() {
    const api = getApi();
    if (!adminBkashEl) return;
    if (!api || typeof api.getWalletSettings !== "function") {
      adminBkashEl.textContent = "Unavailable";
      return;
    }
    adminBkashEl.textContent = "Loading...";
    try {
      const res = await api.getWalletSettings();
      adminBkashEl.textContent = (res && res.bkashNumber) || "Not set";
    } catch (err) {
      adminBkashEl.textContent = "Unavailable";
    }
  }

  function bindWalletUI() {
    if (uiBound) return;
    uiBound = true;

    modal = document.getElementById("walletModal");
    modalTitle = document.getElementById("walletModalTitle");
    closeModalBtn = document.getElementById("closeWalletModal");
    depositBtn = document.getElementById("depositBtn");
    withdrawBtn = document.getElementById("withdrawBtn");

    depositForm = document.getElementById("depositForm");
    withdrawForm = document.getElementById("withdrawForm");
    adminBkashEl = document.getElementById("adminBkash");
    modalMsg = document.getElementById("walletModalMsg");

    depAmount = document.getElementById("depAmount");
    depSender = document.getElementById("depSender");
    depTrx = document.getElementById("depTrx");
    submitDeposit = document.getElementById("submitDeposit");

    wdAmount = document.getElementById("wdAmount");
    wdBkash = document.getElementById("wdBkash");
    submitWithdraw = document.getElementById("submitWithdraw");

    if (depositBtn) depositBtn.addEventListener("click", () => openModal("deposit"));
    if (withdrawBtn) withdrawBtn.addEventListener("click", () => openModal("withdraw"));
    if (closeModalBtn) closeModalBtn.addEventListener("click", closeModal);

    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeModal();
      });
    }

    if (submitDeposit) {
      submitDeposit.addEventListener("click", async () => {
        const api = getApi();
        if (!api || typeof api.requestDeposit !== "function") {
          setModalMsg("Wallet API is not loaded.");
          return;
        }

        setModalMsg("");
        submitDeposit.disabled = true;
        try {
          const res = await api.requestDeposit({
            amount: depAmount ? depAmount.value : "",
            senderNumber: depSender ? depSender.value.trim() : "",
            trxId: depTrx ? depTrx.value.trim() : ""
          });
          setModalMsg((res && res.message) || "Deposit submitted.");
          if (depAmount) depAmount.value = "";
          if (depSender) depSender.value = "";
          if (depTrx) depTrx.value = "";
          await loadWallet();
        } catch (err) {
          setModalMsg((err && err.message) || "Deposit failed.");
        } finally {
          submitDeposit.disabled = false;
        }
      });
    }

    if (submitWithdraw) {
      submitWithdraw.addEventListener("click", async () => {
        const api = getApi();
        if (!api || typeof api.requestWithdraw !== "function") {
          setModalMsg("Wallet API is not loaded.");
          return;
        }

        setModalMsg("");
        submitWithdraw.disabled = true;
        try {
          const res = await api.requestWithdraw({
            amount: wdAmount ? wdAmount.value : "",
            bkashNumber: wdBkash ? wdBkash.value.trim() : ""
          });
          setModalMsg((res && res.message) || "Withdrawal submitted.");
          if (wdAmount) wdAmount.value = "";
          if (wdBkash) wdBkash.value = "";
          await loadWallet();
        } catch (err) {
          setModalMsg((err && err.message) || "Withdraw failed.");
        } finally {
          submitWithdraw.disabled = false;
        }
      });
    }
  }

  async function loadWallet() {
    try {
      showMessage("Loading wallet information...");

      const api = getApi();
      if (!api || typeof api.getWalletInformation !== "function") {
        throw new Error("Wallet API is not loaded.");
      }

      const result = await api.getWalletInformation();
      if (!result || result.success !== true || !result.wallet) {
        throw new Error("Wallet information is unavailable.");
      }

      const wallet = result.wallet;
      showBalance(wallet);

      const pending =
        wallet.pendingBalance !== undefined
          ? Number(wallet.pendingBalance || 0)
          : Number(wallet.pending_balance_paisa || 0) / 100;

      showMessage(
        "Currency: " + (wallet.currency || "BDT") + " | Pending: ৳" + pending.toFixed(2)
      );

      try {
        const transactionResult =
          typeof api.getWalletTransactions === "function"
            ? await api.getWalletTransactions()
            : null;
        showTransactions(
          transactionResult && transactionResult.success === true
            ? transactionResult.transactions
            : []
        );
      } catch (error) {
        console.error("Transaction error:", error);
        showTransactions([]);
      }
    } catch (error) {
      console.error("Wallet error:", error);
      showMessage(error.message || "Unable to load wallet.");
    }
  }

  function checkWalletAccess() {
    if (!window.firebase || !firebase.auth) {
      showMessage("Firebase Auth is not available.");
      return;
    }

    const auth = firebase.auth();
    auth.onAuthStateChanged(function (user) {
      if (!user) {
        showMessage("Please login to continue.");
        showLoginModal("");
        return;
      }

      if (
        user.email &&
        !user.email.endsWith("@phone.gamezora.invalid") &&
        !user.emailVerified
      ) {
        if (authSignOutBusy) return;
        authSignOutBusy = true;
        auth.signOut().then(function () {
          authSignOutBusy = false;
          showLoginModal("Please verify your email first.");
        });
        return;
      }

      hideLoginModal();
      bindWalletUI();
      loadWallet();
    });
  }

  checkWalletAccess();
})();
