(function () {
  "use strict";

  const API_BASE_URL = "https://gamezora-backend-v2.saffanmd699.workers.dev";
  const ADMIN_UID = "9wWK3hakk1gE9nNab96Qk6YHP143";
  const AUTH_WAIT_MS = 8000;

  async function getAuthToken() {
    if (!window.firebase || !firebase.auth) {
      throw new Error("Firebase Auth is not available.");
    }

    const auth = firebase.auth();
    let user = auth.currentUser;

    if (!user) {
      user = await new Promise((resolve) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          unsub();
          resolve(auth.currentUser || null);
        }, AUTH_WAIT_MS);

        const unsub = auth.onAuthStateChanged((u) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          unsub();
          resolve(u);
        });
      });
    }

    if (!user) throw new Error("Please login first.");
    if (
      user.uid !== ADMIN_UID &&
      user.email &&
      !user.email.endsWith("@phone.gamezora.invalid") &&
      !user.emailVerified
    ) {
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

    const rawText = await response.text().catch(() => "");
    let data = {};
    if (rawText) {
      try {
        data = JSON.parse(rawText);
      } catch (_) {
        data = { message: rawText.slice(0, 160) };
      }
    }

    if (!response.ok || data.success === false) {
      const fallback =
        response.status === 401
          ? "Session expired. Please login again."
          : response.status === 403
            ? "Admin permission denied."
            : "Wallet request failed (" + response.status + ").";
      throw new Error(data.error || data.message || fallback);
    }

    return data;
  }

  const api = {
    // User wallet endpoints
    getWalletInformation: () => apiRequest("/wallet"),
    getWalletTransactions: () => apiRequest("/wallet/transactions"),
    getWalletSettings: () => apiRequest("/wallet/settings"),
    requestDeposit: (payload) =>
      apiRequest("/deposit/request", { method: "POST", body: JSON.stringify(payload) }),
    requestWithdraw: (payload) =>
      apiRequest("/withdraw/request", { method: "POST", body: JSON.stringify(payload) }),

    // Admin endpoints (match these paths with your Cloudflare Worker)
    getAdminRequests: () => apiRequest("/admin/wallet/requests"),
    approveDeposit: (requestId) =>
      apiRequest("/admin/deposit/" + encodeURIComponent(requestId) + "/approve", {
        method: "POST"
      }),
    rejectDeposit: (requestId, reason = "") =>
      apiRequest("/admin/deposit/" + encodeURIComponent(requestId) + "/reject", {
        method: "POST",
        body: JSON.stringify({ reason })
      }),
    updateWalletSettings: (payload) =>
      apiRequest("/admin/wallet/settings", {
        method: "POST",
        body: JSON.stringify(payload)
      })
  };

  window.GameZoraWalletAPI = api;
  window.WalletAPI = api;
})();
