
(function () {
  "use strict";

  const API_BASE_URL =
    "https://gamezora-backend-v2.saffanmd699.workers.dev";

  const AUTH_WAIT_MS = 8000;
  const REQUEST_TIMEOUT_MS = 20000;
  const USER_PAGE_SIZE = 1000;

  function getAuth() {
    if (!window.firebase || !firebase.auth) {
      throw new Error("Firebase Auth is not available.");
    }
    return firebase.auth();
  }

  async function waitForUser() {
    const auth = getAuth();

    if (auth.currentUser) return auth.currentUser;

    return await new Promise((resolve) => {
      let done = false;
      let unsub = () => {};

      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        unsub();
        resolve(auth.currentUser || null);
      }, AUTH_WAIT_MS);

      unsub = auth.onAuthStateChanged((user) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        unsub();
        resolve(user || null);
      });
    });
  }

  async function getAuthToken(forceRefresh = false) {
    const user = await waitForUser();

    if (!user) {
      throw new Error("Admin login required.");
    }

    return await user.getIdToken(forceRefresh);
  }

  async function fetchWithTimeout(url, options, timeoutMs = REQUEST_TIMEOUT_MS) {
    const controller =
      typeof AbortController !== "undefined"
        ? new AbortController()
        : null;

    const timer = controller
      ? setTimeout(() => controller.abort(), timeoutMs)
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
    const rawText = await response.text().catch(() => "");

    if (!rawText) return {};

    try {
      return JSON.parse(rawText);
    } catch (_) {
      return { message: rawText.slice(0, 180) };
    }
  }

  function requireId(requestId) {
    const id = String(requestId || "").trim();

    if (!id) {
      throw new Error("Missing request ID.");
    }

    return encodeURIComponent(id);
  }

  async function adminRequest(endpoint, options = {}, retryOnAuth = true) {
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
        throw new Error("Admin server timed out. Please try again.");
      }

      throw new Error("Network error while contacting admin API.");
    }

    if (response.status === 401 && retryOnAuth) {
      return adminRequest(endpoint, options, false);
    }

    const data = await parseResponse(response);

    if (!response.ok || data.success === false) {
      const fallback =
        response.status === 401
          ? "Admin session expired. Please login again."
          : response.status === 403
            ? "Admin permission denied."
            : "Admin API request failed (" + response.status + ").";

      throw new Error(
        data.error || data.message || fallback
      );
    }

    return data;
  }

  function makeQuery(params = {}) {
    const qs = new URLSearchParams();

    Object.keys(params).forEach((key) => {
      const value = params[key];

      if (
        value !== undefined &&
        value !== null &&
        String(value).trim() !== ""
      ) {
        qs.set(key, String(value));
      }
    });

    const query = qs.toString();

    return query ? "?" + query : "";
  }

  /*
   * Fetch ALL Firebase users.
   * Worker must return:
   * {
   *   success: true,
   *   users: [],
   *   nextPageToken: "..." or null
   * }
   */
  async function getAllUsers(params = {}) {
    const users = [];
    const seenTokens = new Set();

    let pageToken = "";
    let pageCount = 0;

    while (true) {
      pageCount++;

      const queryParams = {
        limit: USER_PAGE_SIZE
      };

      if (pageToken) {
        queryParams.pageToken = pageToken;
      }

      const result = await adminRequest(
        "/admin/users" + makeQuery(queryParams)
      );

      const pageUsers = Array.isArray(result.users)
        ? result.users
        : Array.isArray(result.items)
          ? result.items
          : Array.isArray(result.data)
            ? result.data
            : [];

      users.push(...pageUsers);

      const nextToken = String(
        result.nextPageToken ||
        result.next_page_token ||
        ""
      ).trim();

      if (!nextToken) break;

      if (seenTokens.has(nextToken)) {
        throw new Error(
          "User pagination stopped because the server repeated a page token."
        );
      }

      seenTokens.add(nextToken);
      pageToken = nextToken;
    }

    return {
      success: true,
      users,
      totalUsers: users.length,
      pagesFetched: pageCount
    };
  }

  const adminApi = {
    getRequests: (params = {}) => {
      return adminRequest(
        "/admin/wallet/requests" +
        makeQuery({
          type: params.type,
          status: params.status
        })
      );
    },

    approveDeposit: (requestId, note = "") =>
      adminRequest(
        "/admin/deposit/" + requireId(requestId) + "/approve",
        {
          method: "POST",
          body: JSON.stringify({ note })
        }
      ),

    rejectDeposit: (requestId, reason = "") =>
      adminRequest(
        "/admin/deposit/" + requireId(requestId) + "/reject",
        {
          method: "POST",
          body: JSON.stringify({ reason })
        }
      ),

    approveWithdraw: (requestId, trxId = "", note = "") =>
      adminRequest(
        "/admin/withdraw/" + requireId(requestId) + "/approve",
        {
          method: "POST",
          body: JSON.stringify({ trxId, note })
        }
      ),

    rejectWithdraw: (requestId, reason = "") =>
      adminRequest(
        "/admin/withdraw/" + requireId(requestId) + "/reject",
        {
          method: "POST",
          body: JSON.stringify({ reason })
        }
      ),

    getSettings: async () => {
      const res = await adminRequest(
        "/admin/wallet/settings"
      );

      const src = res.settings || res.data || res;

      const bkashNumber =
        src.bkashNumber ||
        src.bkash_number ||
        "";

      return {
        ...res,
        bkashNumber
      };
    },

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

    getOverview: () =>
      adminRequest("/admin/overview"),

    // Always fetch every page, not just the first 150 users.
    getUsers: (params = {}) =>
      getAllUsers(params),

    setUserStatus: (payload = {}) =>
      adminRequest(
        "/admin/users/status",
        {
          method: "POST",
          body: JSON.stringify({
            user_id: String(
              payload.user_id || ""
            ).trim(),

            device_id: String(
              payload.device_id || ""
            ).trim(),

            action: String(
              payload.action || ""
            ).trim().toLowerCase(),

            reason: String(
              payload.reason || ""
            ).trim()
          })
        }
      )
  };

  window.GZ_API_BASE = API_BASE_URL;
  window.GameZoraAdminAPI = adminApi;
  window.AdminAPI = adminApi;
})();
