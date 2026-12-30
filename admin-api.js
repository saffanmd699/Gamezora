
(function () {
  "use strict";

  const API_BASE_URL =
    "https://gamezora-backend-v2.saffanmd699.workers.dev";

  const AUTH_WAIT_MS = 8000;
  const REQUEST_TIMEOUT_MS = 15000;

  function getAuth() {
    if (!window.firebase || !firebase.auth) {
      throw new Error("Firebase Auth is not available.");
    }
    return firebase.auth();
  }

  async function waitForUser() {
    const auth = getAuth();

    if (auth.currentUser) {
      return auth.currentUser;
    }

    return new Promise((resolve) => {
      let done = false;
      let unsub = null;

      const finish = (user) => {
        if (done) return;

        done = true;
        clearTimeout(timer);

        if (typeof unsub === "function") {
          unsub();
        }

        resolve(user || null);
      };

      const timer = setTimeout(() => {
        finish(auth.currentUser || null);
      }, AUTH_WAIT_MS);

      unsub = auth.onAuthStateChanged(finish);
    });
  }

  async function getAuthToken(forceRefresh = false) {
    const user = await waitForUser();

    if (!user) {
      throw new Error("Admin login required.");
    }

    return user.getIdToken(forceRefresh);
  }

  async function fetchWithTimeout(url, options) {
    const controller =
      typeof AbortController !== "undefined"
        ? new AbortController()
        : null;

    const timer = controller
      ? setTimeout(
          () => controller.abort(),
          REQUEST_TIMEOUT_MS
        )
      : null;

    try {
      return await fetch(url, {
        ...options,
        signal: controller ? controller.signal : undefined
      });
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function parseResponse(response) {
    const raw = await response.text().catch(() => "");

    if (!raw) return {};

    try {
      return JSON.parse(raw);
    } catch (_) {
      return {
        message: raw.slice(0, 300)
      };
    }
  }

  async function adminRequest(
    endpoint,
    options = {},
    retryOnAuth = true
  ) {
    const token = await getAuthToken(!retryOnAuth);

    const headers = {
      Authorization: "Bearer " + token,
      Accept: "application/json",
      ...(options.body
        ? { "Content-Type": "application/json" }
        : {}),
      ...(options.headers || {})
    };

    let response;

    try {
      response = await fetchWithTimeout(
        API_BASE_URL + endpoint,
        {
          method: options.method || "GET",
          headers,
          body: options.body
        }
      );
    } catch (err) {
      if (err && err.name === "AbortError") {
        throw new Error(
          "Admin server timed out. Please try again."
        );
      }

      throw new Error(
        "Network error while contacting admin API."
      );
    }

    if (response.status === 401 && retryOnAuth) {
      return adminRequest(
        endpoint,
        options,
        false
      );
    }

    const data = await parseResponse(response);

    if (!response.ok || data.success === false) {
      const fallback =
        response.status === 401
          ? "Admin session expired. Please login again."
          : response.status === 403
            ? "Admin permission denied."
            : "Admin API request failed (" +
              response.status +
              ").";

      throw new Error(
        data.error ||
        data.message ||
        fallback
      );
    }

    return data;
  }

  function requireId(id) {
    const value = String(id || "").trim();

    if (!value) {
      throw new Error("Missing request ID.");
    }

    return encodeURIComponent(value);
  }

  function queryString(params = {}) {
    const query = new URLSearchParams();

    Object.keys(params).forEach((key) => {
      const value = params[key];

      if (
        value !== undefined &&
        value !== null &&
        String(value).trim() !== ""
      ) {
        query.set(key, String(value));
      }
    });

    const result = query.toString();

    return result ? "?" + result : "";
  }

  const adminApi = {

    // Dashboard statistics only.
    // No user list and no pagination.
    getOverview: () =>
      adminRequest("/admin/overview"),

    // Wallet request list.
    getRequests: (params = {}) =>
      adminRequest(
        "/admin/wallet/requests" +
        queryString({
          type: params.type,
          status: params.status
        })
      ),

    // Deposit approval.
    approveDeposit: (requestId, note = "") =>
      adminRequest(
        "/admin/deposit/" +
        requireId(requestId) +
        "/approve",
        {
          method: "POST",
          body: JSON.stringify({ note })
        }
      ),

    // Deposit rejection.
    rejectDeposit: (requestId, reason = "") =>
      adminRequest(
        "/admin/deposit/" +
        requireId(requestId) +
        "/reject",
        {
          method: "POST",
          body: JSON.stringify({ reason })
        }
      ),

    // Withdrawal approval.
    approveWithdraw: (
      requestId,
      trxId = "",
      note = ""
    ) =>
      adminRequest(
        "/admin/withdraw/" +
        requireId(requestId) +
        "/approve",
        {
          method: "POST",
          body: JSON.stringify({
            trxId,
            note
          })
        }
      ),

    // Withdrawal rejection.
    rejectWithdraw: (requestId, reason = "") =>
      adminRequest(
        "/admin/withdraw/" +
        requireId(requestId) +
        "/reject",
        {
          method: "POST",
          body: JSON.stringify({ reason })
        }
      ),

    // Read payment settings.
    getSettings: async () => {
      const result = await adminRequest(
        "/admin/wallet/settings"
      );

      const source =
        result.settings ||
        result.data ||
        result;

      return {
        ...result,
        bkashNumber:
          source.bkashNumber ||
          source.bkash_number ||
          ""
      };
    },

    // Update payment settings.
    updateSettings: (payload = {}) => {
      const bkashNumber = String(
        payload.bkashNumber ||
        payload.bkash_number ||
        ""
      )
        .replace(/\D/g, "")
        .slice(0, 11);

      return adminRequest(
        "/admin/wallet/settings",
        {
          method: "POST",
          body: JSON.stringify({
            ...payload,
            bkashNumber,
            bkash_number: bkashNumber
          })
        }
      );
    },

    // Lock / Unlock / Block / Unblock.
    setUserStatus: (payload = {}) => {
      const userId = String(
        payload.user_id ||
        payload.uid ||
        ""
      ).trim();

      const action = String(
        payload.action || ""
      )
        .trim()
        .toLowerCase();

      if (!userId) {
        throw new Error("User UID is required.");
      }

      if (
        ![
          "lock",
          "unlock",
          "block",
          "unblock"
        ].includes(action)
      ) {
        throw new Error("Invalid account action.");
      }

      return adminRequest(
        "/admin/users/status",
        {
          method: "POST",
          body: JSON.stringify({
            user_id: userId,
            device_id: String(
              payload.device_id || ""
            ).trim(),
            action,
            reason: String(
              payload.reason || ""
            ).trim()
          })
        }
      );
    }
  };

  window.GZ_API_BASE = API_BASE_URL;
  window.GameZoraAdminAPI = adminApi;
  window.AdminAPI = adminApi;

})();
