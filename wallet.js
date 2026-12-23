
(function () {
  "use strict";

  const LOGIN_PAGE = "./login.html";

  function showMessage(message) {
    const status = document.querySelector(".balance-status");
    if (status) status.textContent = message;
  }

  function showBalance(amount) {
    const balance = document.querySelector(".wallet-card h1");

    if (!balance) return;

    const value = Number(amount);

    if (!Number.isFinite(value)) return;

    balance.textContent = "৳ " + value.toFixed(2);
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

      showBalance(result.wallet.availableBalance);

      showMessage(
        "Currency: " + (result.wallet.currency || "BDT") +
        " | Pending: ৳" +
        Number(result.wallet.pendingBalance || 0).toFixed(2)
      );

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
