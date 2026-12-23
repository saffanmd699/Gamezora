
(function () {
  "use strict";

  const LOGIN_PAGE = "./login.html";

  function showMessage(message) {
    const status = document.querySelector(".balance-status");
    if (status) status.textContent = message;
  }

  function showBalance(amount) {
    const balance = document.querySelector(".wallet-card h1");

    if (!balance || amount === undefined || amount === null) {
      return;
    }

    const paisa = Number(amount);

    if (!Number.isFinite(paisa)) return;

    balance.textContent = "৳ " + (paisa / 100).toFixed(2);
  }

  async function loadWallet(user) {
    try {
      showMessage("Loading wallet information...");

      if (!window.GameZoraWalletAPI) {
        throw new Error("Wallet API is not loaded.");
      }

      const result =
        await window.GameZoraWalletAPI.getWalletInformation();

      if (!result || result.success !== true || !result.wallet) {
        throw new Error("Wallet information is unavailable.");
      }

      showBalance(result.wallet.available_balance_paisa);

      showMessage("Wallet information loaded successfully.");

    } catch (error) {
      console.error("Wallet error:", error);
      showMessage(error.message || "Unable to load wallet information.");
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

      loadWallet(user);
    });
  }

  checkWalletAccess();

})();
