(function () {
  "use strict";

  const FALLBACK_ADMIN_BKASH = "01354055665";
  const DEFAULT_PHONE_TAIL = "1700000000";
  const DEFAULT_TRX_PREFIX = "TRX-";

  function getApi() {
    return window.GameZoraWalletAPI || window.WalletAPI || null;
  }

  function getAuth() {
    if (window.auth && typeof window.auth.onAuthStateChanged === "function") {
      return window.auth;
    }
    if (window.firebase && typeof window.firebase.auth === "function") {
      return window.firebase.auth();
    }
    return null;
  }

  const balanceEl = document.querySelector(".wallet-card h1");
  const statusEl = document.querySelector(".balance-status");
  const depositHistoryListEl = document.getElementById("depositHistoryList");
  const depositHistoryCountEl = document.getElementById("depositHistoryCount");

  let modal, modalTitle, closeModalBtn, depositBtn, withdrawBtn;
  let depositForm, withdrawForm, adminBkashEl, copyBkashBtn, modalMsg;
  let depAmount, depSender, depTrx, submitDeposit;
  let wdAmount, wdBkash, wdPassword, submitWithdraw;
  let uiBound = false;

  let loginModal, loginEmail, loginPassword, loginSubmit, loginMsg;

  function setModalMsg(text, isError) {
    if (!modalMsg) return;
    modalMsg.textContent = text || "";
    modalMsg.style.color = isError ? "#b91c1c" : "#0f766e";
  }

  function showMessage(message) {
    if (statusEl) statusEl.textContent = message;
  }

  function normalizeBdPhone(rawValue) {
    let digits = String(rawValue || "").replace(/\D/g, "");
    if (digits.startsWith("880")) digits = digits.slice(3);
    if (digits.startsWith("0")) digits = digits.slice(1);
    if (digits.length === 10 && digits.startsWith("1")) return "0" + digits;
    if (digits.length === 11 && digits.startsWith("01")) return digits;
    return "";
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
    return (
      document.getElementById("txList") ||
      (function () {
        const sections = document.querySelectorAll(".section");
        for (const section of sections) {
          const heading = section.querySelector("h3");
          if (heading && heading.textContent.trim() === "Recent Transactions") {
            return section.querySelector(".empty, .tx-list");
          }
        }
        return null;
      })()
    );
  }

  function renderDepositHistory(transactions) {
    if (!depositHistoryListEl) return;
    const deposits = (Array.isArray(transactions) ? transactions : []).filter(function (t) {
      return String(t.type || "").toLowerCase().includes("deposit");
    });

    if (depositHistoryCountEl) {
      depositHistoryCountEl.textContent = String(deposits.length);
    }

    depositHistoryListEl.replaceChildren();
    if (!deposits.length) {
      const empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = "No deposit history yet.";
      depositHistoryListEl.appendChild(empty);
      return;
    }

    deposits.slice(0, 10).forEach(function (item) {
      const row = document.createElement("div");
      row.className = "gz-history-item";

      const left = document.createElement("div");
      const title = document.createElement("div");
      title.style.fontWeight = "700";
      title.style.fontSize = "13px";
      title.textContent = item.trx_id || item.trxId || item.description || "Deposit Request";

      const sub = document.createElement("div");
      sub.style.fontSize = "11.5px";
      sub.style.color = "#64748b";
      const dt = item.created_at ? new Date(item.created_at) : null;
      sub.textContent = dt && !isNaN(dt.getTime()) ? dt.toLocaleString() : "Pending review";
      left.append(title, sub);

      const right = document.createElement("div");
      right.style.textAlign = "right";

      const paisa = Number(item.amount_paisa || 0);
      const amt = document.createElement("div");
      amt.style.fontWeight = "800";
      amt.style.fontSize = "13px";
      amt.textContent = "৳ " + Math.abs(paisa / 100).toFixed(2);

      const st = String(item.status || "pending").toLowerCase();
      const badge = document.createElement("span");
      badge.className = "gz-status " + (["approved", "rejected"].includes(st) ? st : "pending");
      badge.textContent = st;

      right.append(amt, badge);
      row.append(left, right);
      depositHistoryListEl.appendChild(row);
    });
  }

  function showTransactions(transactions) {
    renderDepositHistory(transactions);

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
      "display:none;position:fixed;inset:0;background:rgba(0,0,0,.6);align-items:center;justify-content:center;padding:16px;z-index:10000;";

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
      "width:100%;padding:11px;border:0;border-radius:8px;background:#0F766E;color:#fff;font-weight:700;cursor:pointer;";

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
      const auth = getAuth();
      if (!auth) {
        loginMsg.textContent = "Firebase Auth unavailable.";
        return;
      }
      loginMsg.textContent = "";
      loginSubmit.disabled = true;
      try {
        await auth.signInWithEmailAndPassword(loginEmail.value.trim(), loginPassword.value);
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
    const auth = getAuth();
    if (!auth || !auth.currentUser) {
      showLoginModal("Please login first.");
      return;
    }
    if (!modal) return;
    setModalMsg("", false);
    modal.style.display = "flex";

    if (mode === "deposit") {
      if (modalTitle) modalTitle.textContent = "DEPOSIT";
      if (depositForm) depositForm.style.display = "block";
      if (withdrawForm) withdrawForm.style.display = "none";
      loadBkashNumber();
    } else {
      if (modalTitle) modalTitle.textContent = "WITHDRAW";
      if (depositForm) depositForm.style.display = "none";
      if (withdrawForm) withdrawForm.style.display = "block";
    }
  }

  function closeModal() {
    if (modal) modal.style.display = "none";
  }

  async function loadBkashNumber() {
    if (!adminBkashEl) return;
    adminBkashEl.textContent = FALLBACK_ADMIN_BKASH;

    const api = getApi();
    if (!api || typeof api.getWalletSettings !== "function") return;

    try {
      const res = await api.getWalletSettings();
      if (res && res.bkashNumber) {
        adminBkashEl.textContent = String(res.bkashNumber).trim();
      }
    } catch (_) {
      adminBkashEl.textContent = FALLBACK_ADMIN_BKASH;
    }
  }

  async function copyAdminBkash() {
    const numberText = ((adminBkashEl && adminBkashEl.textContent) || FALLBACK_ADMIN_BKASH).trim();
    if (!numberText) return;

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(numberText);
      } else {
        const temp = document.createElement("textarea");
        temp.value = numberText;
        document.body.appendChild(temp);
        temp.select();
        document.execCommand("copy");
        document.body.removeChild(temp);
      }
      if (copyBkashBtn) {
        const prev = copyBkashBtn.textContent;
        copyBkashBtn.textContent = "COPIED";
        setTimeout(function () {
          copyBkashBtn.textContent = prev || "COPY";
        }, 1400);
      }
      setModalMsg("bKash number copied.", false);
    } catch (_) {
      setModalMsg("Could not copy number.", true);
    }
  }

  async function reauthCurrentUser(password) {
    const auth = getAuth();
    const user = auth && auth.currentUser;
    if (!user || !user.email) {
      throw new Error("Email account re-authentication unavailable.");
    }
    if (!password) {
      throw new Error("Please enter your account password.");
    }
    const cred = firebase.auth.EmailAuthProvider.credential(user.email, password);
    await user.reauthenticateWithCredential(cred);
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
    copyBkashBtn = document.getElementById("copyBkashBtn");
    modalMsg = document.getElementById("walletModalMsg");

    depAmount = document.getElementById("depAmount");
    depSender = document.getElementById("depSender");
    depTrx = document.getElementById("depTrx");
    submitDeposit = document.getElementById("submitDeposit");

    wdAmount = document.getElementById("wdAmount");
    wdBkash = document.getElementById("wdBkash");
    wdPassword = document.getElementById("wdPassword");
    submitWithdraw = document.getElementById("submitWithdraw");

    if (adminBkashEl) adminBkashEl.textContent = FALLBACK_ADMIN_BKASH;

    if (depositBtn) depositBtn.addEventListener("click", () => openModal("deposit"));
    if (withdrawBtn) withdrawBtn.addEventListener("click", () => openModal("withdraw"));
    if (closeModalBtn) closeModalBtn.addEventListener("click", closeModal);
    if (copyBkashBtn) copyBkashBtn.addEventListener("click", copyAdminBkash);

    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeModal();
      });
    }

    if (submitDeposit) {
      submitDeposit.addEventListener("click", async () => {
        const api = getApi();
        if (!api || typeof api.requestDeposit !== "function") {
          setModalMsg("Wallet API is not loaded.", true);
          return;
        }

        const amountVal = Number(depAmount ? depAmount.value : 0);
        const senderPhone = normalizeBdPhone(depSender ? depSender.value : "");
        const trxVal = (depTrx ? depTrx.value : "").trim();

        if (!amountVal || amountVal <= 0) {
          setModalMsg("Please enter a valid deposit amount.", true);
          return;
        }
        if (!senderPhone) {
          setModalMsg("Please enter a valid 11-digit bKash number.", true);
          return;
        }
        if (!trxVal || trxVal.toUpperCase() === "TRX-" || trxVal.length < 6) {
          setModalMsg("ট্রানজেকশন আইডি ছাড়া টাকা জমা হবে না।", true);
          return;
        }

        setModalMsg("", false);
        submitDeposit.disabled = true;
        try {
          const res = await api.requestDeposit({
            amount: String(amountVal),
            senderNumber: senderPhone,
            trxId: trxVal
          });
          setModalMsg((res && res.message) || "Deposit submitted for admin approval.", false);
          if (depAmount) depAmount.value = "500";
          if (depSender) depSender.value = DEFAULT_PHONE_TAIL;
          if (depTrx) depTrx.value = DEFAULT_TRX_PREFIX;
          await loadWallet();
        } catch (err) {
          setModalMsg((err && err.message) || "Deposit failed.", true);
        } finally {
          submitDeposit.disabled = false;
        }
      });
    }

    if (submitWithdraw) {
      submitWithdraw.addEventListener("click", async () => {
        const api = getApi();
        if (!api || typeof api.requestWithdraw !== "function") {
          setModalMsg("Wallet API is not loaded.", true);
          return;
        }

        const amountVal = Number(wdAmount ? wdAmount.value : 0);
        const bkashPhone = normalizeBdPhone(wdBkash ? wdBkash.value : "");
        const password = wdPassword ? wdPassword.value : "";

        if (!amountVal || amountVal <= 0) {
          setModalMsg("Please enter a valid withdraw amount.", true);
          return;
        }
        if (!bkashPhone) {
          setModalMsg("Please enter a valid 11-digit bKash number.", true);
          return;
        }
        if (!password || password.replace(/•/g, "").trim() === "") {
          setModalMsg("Please enter your account password.", true);
          return;
        }

        setModalMsg("", false);
        submitWithdraw.disabled = true;
        try {
          await reauthCurrentUser(password);
          const res = await api.requestWithdraw({
            amount: String(amountVal),
            bkashNumber: bkashPhone
          });
          setModalMsg((res && res.message) || "Withdrawal submitted for review.", false);
          if (wdAmount) wdAmount.value = "500";
          if (wdBkash) wdBkash.value = DEFAULT_PHONE_TAIL;
          if (wdPassword) wdPassword.value = "";
          await loadWallet();
        } catch (err) {
          setModalMsg((err && err.message) || "Withdraw failed.", true);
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
    const auth = getAuth();
    if (!auth) {
      showMessage("Firebase Auth is not available.");
      return;
    }

    bindWalletUI();

    auth.onAuthStateChanged(function (user) {
      if (!user) {
        showMessage("Please login to continue.");
        showLoginModal("");
        return;
      }

      hideLoginModal();
      loadWallet();
    });
  }

  window.GameZoraWallet = { reload: loadWallet };
  checkWalletAccess();
})();
