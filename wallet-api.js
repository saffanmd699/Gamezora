
(function () {
  "use strict";

  const API_BASE_URL =
    "https://gamezora-backend-v2.saffanmd699.workers.dev";

  async function getAuthToken() {
    if (!window.firebase || !firebase.auth) {
      throw new Error("Firebase Auth is not available.");
    }

    const user = firebase.auth().currentUser;

    if (!user) {
      throw new Error("Please login first.");
    }

    if (user.email && !user.emailVerified) {
      throw new Error("Please verify your email first.");
    }

    return await user.getIdToken();
  }

  async function apiRequest(endpoint) {
    const token = await getAuthToken();

    const response = await fetch(API_BASE_URL + endpoint, {
      method: "GET",
      headers: {
        "Authorization": "Bearer " + token,
        "Accept": "application/json"
      }
    });

    const data = await response.json();

    if (!response.ok || data.success === false) {
      throw new Error(
        data.message || "Wallet request failed."
      );
    }

    return data;
  }

  async function getWalletInformation() {
    return await apiRequest("/wallet");
  }

  async function getWalletTransactions() {
    return await apiRequest("/wallet/transactions");
  }

  window.GameZoraWalletAPI = {
    getWalletInformation,
    getWalletTransactions
  };

})();
