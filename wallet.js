
(function () {
  "use strict";

  const LOGIN_PAGE = "./login.html";

  function showMessage(message) {
    const status = document.querySelector(".balance-status");
    if (status) status.textContent = message;
  }

  function showBalance(wallet) {
    const balance = document.querySelector(".wallet-card h1");
    if (!balance) return;

    let amount = wallet.availableBalance;

    if (amount === undefined) {
      amount = Number(wallet.available_balance_paisa || 0) / 100;
    }

    balance.textContent = "৳ " + Number(amount || 0).toFixed(2);
  }

  function showTransactions(transactions) {
    const sections = document.querySelectorAll(".section");

    let target = null;

    sections.forEach(function (section) {
      const heading = section.querySelector("h3");

      if (
        heading &&
        heading.textContent.trim() === "Recent Transactions"
      ) {
        target = section.querySelector(".empty");
      }
    });

    if (!target) return;

    target.replaceChildren();

    if (!Array.isArray(transactions) || transactions.length === 0) {
      target.textContent = "No transaction records available.";
      return;
    }

    transactions.forEach(function (item) {
      const card = document.createElement("div");
      card.className = "transaction-item";

      const title = document.createElement("strong");
      title.textContent = item.description || item.type || "Transaction";

      const amount = document.createElement("p");
      amount.textContent =
        "৳ " + (Number(item.amount_paisa || 0) / 100).toFixed(2);

      const date = document.createElement("small");

      const parsedDate = item.created_at
        ? new Date(item.created_at)
        : null;

      date.textContent =
        parsedDate && !isNaN(parsedDate.getTime())
          ? parsedDate.toLocaleString()
          : "Date unavailable";

      card.append(title, amount, date);
      target.appendChild(card);
    });
  }

  async function loadWallet() {
    try {
      showMessage("Loading wallet information...");

      const api = window.GameZoraWalletAPI;

      if (!api) {
        throw new Error("Wallet API is not loaded.");
      }

      const result = await api.getWalletInformation();

      if (!result || result.success !== true || !result.wallet) {
        throw new Error("Wallet information is unavailable.");
      }

      const wallet = result.wallet;

      showBalance(wallet);

      const pending = wallet.pendingBalance !== undefined
        ? Number(wallet.pendingBalance || 0)
        : Number(wallet.pending_balance_paisa || 0) / 100;

      showMessage(
        "Currency: " + (wallet.currency || "BDT") +
        " | Pending: ৳" + pending.toFixed(2)
      );

      try {
        const transactionResult = await api.getWalletTransactions();

        if (transactionResult.success === true) {
          showTransactions(transactionResult.transactions);
        } else {
          showTransactions([]);
        }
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

    firebase.auth().onAuthStateChanged(function (user) {
      if (!user) {
        window.location.replace(LOGIN_PAGE);
        return;
      }

      if (user.email && !user.emailVerified) {
        firebase.auth().signOut().then(function () {
          window.location.replace(LOGIN_PAGE);
        });
        return;
      }

      loadWallet();
    });
  }

  checkWalletAccess();

})();
