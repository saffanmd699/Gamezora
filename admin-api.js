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
      throw new Error("Admin login required.");
    }

    return await user.getIdToken();
  }

  async function adminRequest(endpoint, options = {}) {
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
          ? "Admin session expired. Please login again."
          : response.status === 403
            ? "Admin permission denied."
            : "Admin API request failed (" + response.status + ").";
      throw new Error(data.error || data.message || fallback);
    }

    return data;
  }

  const adminApi = {
    getRequests: (params = {}) => {
      const qs = new URLSearchParams();
      if (params.type) qs.set("type", params.type);
      if (params.status) qs.set("status", params.status);
      const query = qs.toString() ? "?" + qs.toString() : "";
      return adminRequest("/admin/wallet/requests" + query);
    },

    approveDeposit: (requestId, note = "") =>
      adminRequest("/admin/deposit/" + encodeURIComponent(requestId) + "/approve", {
        method: "POST",
        body: JSON.stringify({ note })
      }),

    rejectDeposit: (requestId, reason = "") =>
      adminRequest("/admin/deposit/" + encodeURIComponent(requestId) + "/reject", {
        method: "POST",
        body: JSON.stringify({ reason })
      }),

    approveWithdraw: (requestId, trxId = "", note = "") =>
      adminRequest("/admin/withdraw/" + encodeURIComponent(requestId) + "/approve", {
        method: "POST",
        body: JSON.stringify({ trxId, note })
      }),

    rejectWithdraw: (requestId, reason = "") =>
      adminRequest("/admin/withdraw/" + encodeURIComponent(requestId) + "/reject", {
        method: "POST",
        body: JSON.stringify({ reason })
      }),

    getSettings: () => adminRequest("/admin/wallet/settings"),

    updateSettings: (payload) =>
      adminRequest("/admin/wallet/settings", {
        method: "POST",
        body: JSON.stringify(payload)
      })
  };

  window.GameZoraAdminAPI = adminApi;
  window.AdminAPI = adminApi;
})();
