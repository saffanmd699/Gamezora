(function () {
  "use strict";

  const FALLBACK_BKASH = "01354055665";
  let currentFilter = "all";
  let cachedItems = [];
  let unsubscribeRequests = null;

  function getApi() {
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
    if (item.amount !== undefined) return Number(item.amount || 0);
    return Math.abs(Number(item.amount_paisa || 0)) / 100;
  }

  function normalizeItem(docId, data, fallbackType) {
    return {
      id: docId,
      type: String(data.type || fallbackType || "deposit").toLowerCase(),
      status: String(data.status || "pending").toLowerCase(),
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
      amt.textContent = (item.type.includes("withdraw") ? "Withdraw" : "Deposit") + " · ৳" + item.amount.toFixed(2);

      const meta = document.createElement("div");
      meta.className = "req-meta";
      const lines = [
        "bKash: " + item.phone,
        "User: " + item.userId
      ];
      if (item.trxId) lines.push("TrxID: " + item.trxId);
      if (item.reason) lines.push("Reason: " + item.reason);
      meta.textContent = lines.join(" | ");

      left.append(amt, meta);

      const badge = document.createElement("span");
      badge.className = "status " + (["approved", "rejected"].includes(item.status) ? item.status : "pending");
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
    const api = getApi();
    setActionMsg("", false);

    let reason = "";
    if (decision === "rejected") {
      reason = window.prompt("Reject করার কারণ লিখুন (ঐচ্ছিক):", "TrxID / Payment mismatch") || "Rejected by admin";
    }

    try {
      if (decision === "approved" && api && typeof api.approveDeposit === "function" && item.type.includes("deposit")) {
        await api.approveDeposit(item.id);
      } else if (decision === "rejected" && api && typeof api.rejectDeposit === "function" && item.type.includes("deposit")) {
        await api.rejectDeposit(item.id, reason);
      } else if (window.firebase && firebase.firestore) {
        const db = firebase.firestore();
        const col = item.type.includes("withdraw") ? "withdrawals" : "deposits";
        await db.collection(col).doc(item.id).set({
          status: decision,
          rejectReason: decision === "rejected" ? reason : "",
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
      }
      setActionMsg("Request " + decision + " successfully.", false);
    } catch (err) {
      setActionMsg((err && err.message) || "Action failed.", true);
    }
  }

  function startRealtimeRequests() {
    if (unsubscribeRequests) {
      unsubscribeRequests();
      unsubscribeRequests = null;
    }

    if (!window.firebase || !firebase.firestore) {
      const listEl = document.getElementById("adminRequestList");
      if (listEl) listEl.innerHTML = '<div class="empty">Firestore compat SDK not loaded.</div>';
      return;
    }

    const db = firebase.firestore();
    const depMap = new Map();
    const wdMap = new Map();

    function syncAll() {
      const merged = Array.from(depMap.values()).concat(Array.from(wdMap.values()));
      merged.sort((a, b) => {
        const ta = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : Date.parse(a.createdAt || 0) || 0;
        const tb = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : Date.parse(b.createdAt || 0) || 0;
        return tb - ta;
      });
      cachedItems = merged;
      updateStats(cachedItems);
      renderList();
    }

    const unsubDep = db.collection("deposits").onSnapshot((snap) => {
      depMap.clear();
      snap.forEach((doc) => depMap.set(doc.id, normalizeItem(doc.id, doc.data(), "deposit")));
      syncAll();
    }, (err) => setActionMsg(err.message, true));

    const unsubWd = db.collection("withdrawals").onSnapshot((snap) => {
      wdMap.clear();
      snap.forEach((doc) => wdMap.set(doc.id, normalizeItem(doc.id, doc.data(), "withdraw")));
      syncAll();
    }, () => syncAll());

    unsubscribeRequests = function () {
      unsubDep();
      unsubWd();
    };
  }

  async function loadAdminSettings() {
    const inp = document.getElementById("adminBkashInput");
    if (inp) inp.value = FALLBACK_BKASH;
    const api = getApi();
    if (api && typeof api.getWalletSettings === "function") {
      try {
        const res = await api.getWalletSettings();
        if (res && res.bkashNumber && inp) inp.value = String(res.bkashNumber).trim();
      } catch (_) {}
    }
  }

  async function isAdminUser(user) {
    if (!user) return false;
    try {
      const token = await user.getIdTokenResult();
      if (token && token.claims && token.claims.admin === true) return true;
    } catch (_) {}

    if (window.firebase && firebase.firestore) {
      try {
        const doc = await firebase.firestore().collection("admins").doc(user.uid).get();
        if (doc.exists) return true;
      } catch (_) {}
    }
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
      logoutBtn.addEventListener("click", () => firebase.auth().signOut());
    }

    const saveBkashBtn = document.getElementById("saveBkashBtn");
    if (saveBkashBtn) {
      saveBkashBtn.addEventListener("click", async () => {
        const val = (document.getElementById("adminBkashInput")?.value || "").replace(/\D/g, "");
        if (!/^01\d{9}$/.test(val)) {
          setSettingsMsg("সঠিক ১১ ডিজিটের বিকাশ নম্বর দিন।", true);
          return;
        }
        try {
          await firebase.firestore().collection("settings").doc("wallet").set({
            bkashNumber: val,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
          }, { merge: true });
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
        if (unsubscribeRequests) unsubscribeRequests();
        showAuthModal("Admin email ও password দিয়ে লগইন করুন।");
        return;
      }
      const allowed = await isAdminUser(user);
      if (!allowed) {
        showAuthModal("এই অ্যাকাউন্টের Admin অনুমতি নেই।");
        return;
      }
      hideAuthModal();
      loadAdminSettings();
      startRealtimeRequests();
    });
  }
})();
