(function () {
  "use strict";

  const API_BASE_URL = "https://gamezora-backend-v2.saffanmd699.workers.dev";

  async function getAuthToken() {
    if (!window.firebase || !firebase.auth) {
      throw new Error("Firebase Auth is not available.");
    }

    const auth = firebase.auth();
    let user = auth.currentUser;

    if (!user) {
      user = await new Promise((resolve) => {
        const unsub = auth.onAuthStateChanged((u) => {
          unsub();
          resolve(u);
        });
      });
    }

    if (!user) throw new Error("Please login first.");
    if (user.email && !user.email.endsWith("@phone.gamezora.invalid") && !user.emailVerified) {
      throw new Error("Please verify your email first.");
    }

    return await user.getIdToken();
  }

  async function apiRequest(endpoint, options = {}) {
    const token = await getAuthToken();
    const headers = {
      Authorization: "Bearer " + token,
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {})
    };

    const response = await fetch(API_BASE_URL + endpoint, {
      method: options.method || "GET",
      headers,
      body: options.body
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success === false) {
      throw new Error(data.error || data.message || "Wallet request failed.");
    }
    return data;
  }

  const api = {
    getWalletInformation: () => apiRequest("/wallet"),
    getWalletTransactions: () => apiRequest("/wallet/transactions"),
    getWalletSettings: () => apiRequest("/wallet/settings"),
    requestDeposit: (payload) =>
      apiRequest("/deposit/request", { method: "POST", body: JSON.stringify(payload) }),
    requestWithdraw: (payload) =>
      apiRequest("/withdraw/request", { method: "POST", body: JSON.stringify(payload) })
  };

  window.GameZoraWalletAPI = api;
  window.WalletAPI = api;
})();
