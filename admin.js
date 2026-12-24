(function () {
  "use strict";

  const FALLBACK_BKASH = "01354055665";
  const ADMIN_UID = "9wWK3hakk1gE9nNab96Qk6YHP143";
  let currentFilter = "all";
  let cachedItems = [];
  let pollTimer = null;

  function getAdminApi() {
    return window.GameZoraAdminAPI || window.AdminAPI || null;
  }

  function getWalletApi() {
    return window.GameZoraWalletAPI || window.WalletAPI || null;
  }

  function showAuthModal(msg) {
    const modal = document.getElementById("adminAuthModal");
    const msgEl = document.getElementById("admAuthMsg");
    if (msgEl) msgEl.textContent = msg || "";
    if (modal) modal.style.display = "flex";
  }

  function hideAuthModal() {
    const modal = document.getElementById("adminAuthModal");
    if (modal) modal.style.display = "none";
  }

  function setActionMsg(text, isErr) {
    const el = document.getElementById("adminActionMsg");
    if (!el) return;
    el.textContent = text || "";
    el.style.color = isErr ? "#b91c1c" : "#065F46";
  }

  function setSettingsMsg(text, isErr) {
    const el = document.getElementById("settingsMsg");
    if (!el) return;
    el.textContent = text || "";
    el.style.color = isErr ? "#b91c1c" : "#065F46";
  }

  function toAmount(item) {
    if (item.amount !== undefined && item.amount !== null) return Number(item.amount || 0);
    return Math.abs(Number(item.amount_paisa || 0)) / 100;
  }

  function normalizeItem(raw, fallbackType) {
    const data = raw || {};
    const typeRaw = String(data.type || fallbackType || "deposit").toLowerCase();
    const statusRaw = String(data.status || "pending").toLowerCase();
    const normalizedStatus = statusRaw === "completed" ? "approved" : statusRaw;

    return {
      id: data.id || data.requestId || data.docId || "",
      type: typeRaw,
      status: normalizedStatus,
      userId: data.userId || data.uid || data.user_id || "-",
      phone: data.senderNumber || data.sender_number || data.bkashNumber || data.bkash_number || "-",
      trxId: data.trxId || data.trx_id || "",
      reason: data.rejectReason || data.reason || "",
      amount: toAmount(data),
      createdAt: data.created_at || data.createdAt || null
    };
  }

  function updateStats(items) {
    const pendingDep = items.filter((i) => i.type.includes("deposit") && i.status === "pending").length;
    const approvedDepAmt = items
      .filter((i) => i.type.includes("deposit") && i.status === "approved")
      .reduce((sum, i) => sum + i.amount, 0);
    const pendingWd = items.filter((i) => i.type.includes("withdraw") && i.status === "pending").length;

    const el1 = document.getElementById("statPendingDep");
    const el2 = document.getElementById("statApprovedDep");
    const el3 = document.getElementById("statPendingWd");
    const el4 = document.getElementById("statTotalReq");

    if (el1) el1.textContent = String(pendingDep);
    if (el2) el2.textContent = "৳" + approvedDepAmt.toFixed(2);
    if (el3) el3.textContent = String(pendingWd);
    if (el4) el4.textContent = String(items.length);
  }

  function renderList() {
    const listEl = document.getElementById("adminRequestList");
    if (!listEl) return;

    const filtered = cachedItems.filter((item) => {
      if (currentFilter === "deposit") return item.type.includes("deposit");
      if (currentFilter === "withdraw") return item.type.includes("withdraw");
      if (currentFilter === "pending") return item.status === "pending";
      return true;
    });

    listEl.replaceChildren();

    if (filtered.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = "No requests found for this filter.";
      listEl.appendChild(empty);
      return;
    }

    filtered.forEach((item) => {
      const box = document.createElement("div");
      box.className = "req-item";

      const top = document.createElement("div");
      top.className = "req-top";

      const left = document.createElement("div");
      const amt = document.createElement("div");
      amt.className = "req-amt";
      amt.textContent =
        (item.type.includes("withdraw") ? "Withdraw" : "Deposit") + " · ৳" + item.amount.toFixed(2);

      const meta = document.createElement("div");
      meta.className = "req-meta";
      const lines = ["bKash: " + item.phone, "User: " + item.userId];
      if (item.trxId) lines.push("TrxID: " + item.trxId);
      if (item.reason) lines.push("Reason: " + item.reason);
      meta.textContent = lines.join(" | ");

      left.append(amt, meta);

      const badge = document.createElement("span");
      badge.className =
        "status " + (["approved", "rejected"].includes(item.status) ? item.status : "pending");
      badge.textContent = item.status;

      top.append(left, badge);

      const actions = document.createElement("div");
      actions.className = "req-actions";

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "btn-copy";
      copyBtn.textContent = "Copy bKash";
      copyBtn.addEventListener("click", async () => {
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(item.phone);
          }
          setActionMsg("Copied " + item.phone, false);
        } catch (_) {}
      });
      actions.appendChild(copyBtn);

      if (item.status === "pending") {
        const approveBtn = document.createElement("button");
        approveBtn.type = "button";
        approveBtn.className = "btn-approve";
        approveBtn.textContent = "Approve";
        approveBtn.addEventListener("click", () => handleDecision(item, "approved"));

        const rejectBtn = document.createElement("button");
        rejectBtn.type = "button";
        rejectBtn.className = "btn-reject";
        rejectBtn.textContent = "Reject";
        rejectBtn.addEventListener("click", () => handleDecision(item, "rejected"));

        actions.append(approveBtn, rejectBtn);
      }

      box.append(top, actions);
      listEl.appendChild(box);
    });
  }

  async function handleDecision(item, decision) {
    const adminApi = getAdminApi();
    setActionMsg("", false);

    let reason = "";
    let trxId = "";
    if (decision === "rejected") {
      reason =
        window.prompt("Reject করার কারণ লিখুন (ঐচ্ছিক):", "TrxID / Payment mismatch") ||
        "Rejected by admin";
    } else if (item.type.includes("withdraw")) {
      trxId = window.prompt("bKash TrxID লিখুন (ঐচ্ছিক):", "") || "";
    }

    try {
      if (!adminApi) throw new Error("Admin API not loaded.");

      if (item.type.includes("withdraw")) {
        if (decision === "approved") {
          await adminApi.approveWithdraw(item.id, trxId, "");
        } else {
          await adminApi.rejectWithdraw(item.id, reason);
        }
      } else {
        if (decision === "approved") {
          await adminApi.approveDeposit(item.id, "");
        } else {
          await adminApi.rejectDeposit(item.id, reason);
        }
      }

      setActionMsg("Request " + decision + " successfully.", false);
      await loadRequests(true);
    } catch (err) {
      setActionMsg((err && err.message) || "Action failed.", true);
    }
  }

  async function loadRequests(silent) {
    const adminApi = getAdminApi();
    if (!adminApi || typeof adminApi.getRequests !== "function") {
      if (!silent) setActionMsg("Admin API not loaded.", true);
      return;
    }

    try {
      const res = await adminApi.getRequests();
      const rawList = Array.isArray(res) ? res : res && Array.isArray(res.requests) ? res.requests : [];
      const merged = rawList.map((r) => normalizeItem(r, r.type));

      merged.sort((a, b) => {
        const ta = Date.parse(a.createdAt || 0) || 0;
        const tb = Date.parse(b.createdAt || 0) || 0;
        return tb - ta;
      });

      cachedItems = merged;
      updateStats(cachedItems);
      renderList();
      if (!silent) setActionMsg("", false);
    } catch (err) {
      const msg = (err && err.message) || "Failed to load requests.";
      setActionMsg(msg, true);
      const listEl = document.getElementById("adminRequestList");
      if (listEl && cachedItems.length === 0) {
        listEl.replaceChildren();
        const errBox = document.createElement("div");
        errBox.className = "empty";
        errBox.textContent = msg;
        listEl.appendChild(errBox);
      }
    }
  }

  function startPollingRequests() {
    stopPollingRequests();
    loadRequests(false);
    pollTimer = setInterval(() => loadRequests(true), 15000);
  }

  function stopPollingRequests() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  async function loadAdminSettings() {
    const inp = document.getElementById("adminBkashInput");
    if (inp) inp.value = FALLBACK_BKASH;

    const adminApi = getAdminApi();
    const walletApi = getWalletApi();

    try {
      const res =
        adminApi && typeof adminApi.getSettings === "function"
          ? await adminApi.getSettings()
          : walletApi && typeof walletApi.getWalletSettings === "function"
            ? await walletApi.getWalletSettings()
            : null;
      if (res && res.bkashNumber && inp) {
        inp.value = String(res.bkashNumber).trim();
      }
    } catch (_) {}
  }

  async function isAdminUser(user) {
    if (!user) return false;
    if (user.uid === ADMIN_UID) return true;
    try {
      const token = await user.getIdTokenResult();
      if (token && token.claims && token.claims.admin === true) return true;
    } catch (_) {}
    return false;
  }

  function bindEvents() {
    document.querySelectorAll(".tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tab").forEach((t) => t.classList.remove("is-active"));
        btn.classList.add("is-active");
        currentFilter = btn.dataset.filter || "all";
        renderList();
      });
    });

    const loginBtn = document.getElementById("admLoginBtn");
    if (loginBtn) {
      loginBtn.addEventListener("click", async () => {
        const email = (document.getElementById("admEmail")?.value || "").trim();
        const pass = document.getElementById("admPassword")?.value || "";
        loginBtn.disabled = true;
        try {
          await firebase.auth().signInWithEmailAndPassword(email, pass);
        } catch (err) {
          showAuthModal((err && err.message) || "Login failed.");
        } finally {
          loginBtn.disabled = false;
        }
      });
    }

    const logoutBtn = document.getElementById("adminLogoutBtn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", () => {
        stopPollingRequests();
        firebase.auth().signOut();
      });
    }

    const saveBkashBtn = document.getElementById("saveBkashBtn");
    if (saveBkashBtn) {
      saveBkashBtn.addEventListener("click", async () => {
        const val = (document.getElementById("adminBkashInput")?.value || "").replace(/\D/g, "");
        if (!/^01[3-9]\d{8}$/.test(val)) {
          setSettingsMsg("সঠিক ১১ ডিজিটের বিকাশ নম্বর দিন।", true);
          return;
        }
        const adminApi = getAdminApi();
        if (!adminApi || typeof adminApi.updateSettings !== "function") {
          setSettingsMsg("Admin API not loaded.", true);
          return;
        }
        try {
          await adminApi.updateSettings({ bkashNumber: val });
          setSettingsMsg("bKash নম্বর আপডেট হয়েছে: " + val, false);
        } catch (err) {
          setSettingsMsg((err && err.message) || "Save failed.", true);
        }
      });
    }
  }

  bindEvents();

  if (window.firebase && firebase.auth) {
    firebase.auth().onAuthStateChanged(async (user) => {
      if (!user) {
        stopPollingRequests();
        showAuthModal("Admin email ও password দিয়ে লগইন করুন।");
        return;
      }
      const allowed = await isAdminUser(user);
      if (!allowed) {
        stopPollingRequests();
        showAuthModal("এই অ্যাকাউন্টের Admin অনুমতি নেই।");
        return;
      }
      hideAuthModal();
      await loadAdminSettings();
      startPollingRequests();
    });
  }
})();
