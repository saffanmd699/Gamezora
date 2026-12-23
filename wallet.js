
(function () {
  "use strict";

  const LOGIN_PAGE = "./login.html";

  function checkWalletAccess() {
    if (!window.firebase || !firebase.auth) {
      console.error("Firebase Auth is not loaded.");
      showMessage("Authentication system is unavailable. Please try again.");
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

      loadWalletUser(user);
    });
  }

  function showMessage(message) {
    const status = document.querySelector(".balance-status");

    if (status) {
      status.textContent = message;
    }
  }

  function loadWalletUser(user) {
    const status = document.querySelector(".balance-status");

    if (status) {
      status.textContent = "Logged in successfully. Wallet balance is not connected yet.";
    }

    console.log("Wallet user authenticated:", user.uid);
  }

  checkWalletAccess();

})();
