(function () {
  "use strict";

  const API_BASE_URL = "https://gamezora-backend-v2.saffanmd699.workers.dev";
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

    if (!user) {
      throw new Error("Please login first.");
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
        data = { message: rawText.slice(0, 180) };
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
    getWalletInformation: () => apiRequest("/wallet"),
    getWallet: () => apiRequest("/wallet"),
    getWalletTransactions: () => apiRequest("/wallet/transactions"),
    getWalletSettings: () => apiRequest("/wallet/settings"),
    getWalletSummary: async () => {
      const [walletRes, txRes, settingsRes] = await Promise.all([
        apiRequest("/wallet").catch(() => ({})),
        apiRequest("/wallet/transactions").catch(() => ({})),
        apiRequest("/wallet/settings").catch(() => ({}))
      ]);
      return {
        ...(walletRes || {}),
        transactions: Array.isArray(txRes.transactions) ? txRes.transactions : [],
        bkashNumber: settingsRes.bkashNumber,
        nagadNumber: settingsRes.nagadNumber
      };
    },
    requestDeposit: (payload) =>
      apiRequest("/deposit/request", { method: "POST", body: JSON.stringify(payload) }),
    requestWithdraw: (payload) =>
      apiRequest("/withdraw/request", { method: "POST", body: JSON.stringify(payload) }),

    getAdminRequests: (params = {}) => {
      const qs = new URLSearchParams();
      if (params.type) qs.set("type", params.type);
      if (params.status) qs.set("status", params.status);
      const q = qs.toString() ? "?" + qs.toString() : "";
      return apiRequest("/admin/wallet/requests" + q);
    },
    approveDeposit: (requestId, note = "") =>
      apiRequest("/admin/deposit/" + encodeURIComponent(requestId) + "/approve", {
        method: "POST",
        body: JSON.stringify({ note })
      }),
    rejectDeposit: (requestId, reason = "") =>
      apiRequest("/admin/deposit/" + encodeURIComponent(requestId) + "/reject", {
        method: "POST",
        body: JSON.stringify({ reason })
      }),
    approveWithdraw: (requestId, trxId = "", note = "") =>
      apiRequest("/admin/withdraw/" + encodeURIComponent(requestId) + "/approve", {
        method: "POST",
        body: JSON.stringify({ trxId, note })
      }),
    rejectWithdraw: (requestId, reason = "") =>
      apiRequest("/admin/withdraw/" + encodeURIComponent(requestId) + "/reject", {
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
  window.api = api;
})();
