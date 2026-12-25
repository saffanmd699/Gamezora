(function () {
  "use strict";

  const state = {
    allItems: [],
    pendingAction: null,
    uiBound: false,
    reqSeq: 0
  };

  function getApi() {
    return window.GameZoraAdminAPI || window.AdminAPI || null;
  }

  function getEls() {
    return {
      identity: document.getElementById("adminIdentity"),
      status: document.getElementById("adminStatus"),
      toast: document.getElementById("adminToast"),
      list: document.getElementById("requestsList"),
      search: document.getElementById("searchInput"),
      typeFilter: document.getElementById("typeFilter"),
      statusFilter: document.getElementById("statusFilter"),
      refreshBtn: document.getElementById("refreshBtn"),
      logoutBtn: document.getElementById("logoutBtn"),
      bkashInput: document.getElementById("adminBkashInput"),
      saveBkashBtn: document.getElementById("saveBkashBtn"),
      kpiPending: document.getElementById("kpiPending"),
      kpiApproved: document.getElementById("kpiApproved"),
      kpiRejected: document.getElementById("kpiRejected"),
      kpiVolume: document.getElementById("kpiVolume"),
      loginModal: document.getElementById("adminLoginModal"),
      adminEmail: document.getElementById("adminEmail"),
      adminPassword: document.getElementById("adminPassword"),
      adminLoginSubmit: document.getElementById("adminLoginSubmit"),
      loginMsg: document.getElementById("loginMsg"),
      actionModal: document.getElementById("actionModal"),
      actionTitle: document.getElementById("actionModalTitle"),
      actionSub: document.getElementById("actionModalSub"),
      actionTrx: document.getElementById("actionTrxInput"),
      actionNote: document.getElementById("actionNoteInput"),
      actionCancel: document.getElementById("actionCancelBtn"),
      actionConfirm: document.getElementById("actionConfirmBtn"),
      actionErr: document.getElementById("actionErr")
    };
  }

  function setToast(msg, isErr) {
    const els = getEls();
    if (!els.toast) return;
    els.toast.textContent = msg || "";
    els.toast.style.color = isErr ? "#B91C1C" : "#065F46";
  }

  function itemAmount(item) {
    if (item.amount !== undefined && item.amount !== null && item.amount !== "") {
      return Number(item.amount) || 0;
    }
    return Math.abs(Number(item.amount_paisa || 0) / 100);
  }

  function updateKPIs(items) {
    const els = getEls();
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    let volume = 0;

    items.forEach((it) => {
      const st = String(it.status || "pending").toLowerCase();
      if (st === "approved" || st === "completed" || st === "paid") {
        approved++;
        volume += itemAmount(it);
      } else if (st === "rejected" || st === "failed" || st === "cancelled") {
        rejected++;
      } else {
        pending++;
      }
    });

    if (els.kpiPending) els.kpiPending.textContent = String(pending);
    if (els.kpiApproved) els.kpiApproved.textContent = String(approved);
    if (els.kpiRejected) els.kpiRejected.textContent = String(rejected);
    if (els.kpiVolume) els.kpiVolume.textContent = "৳ " + volume.toFixed(2);
  }

  function openActionModal(action, type, id, item) {
    const els = getEls();
    if (!els.actionModal) return;

    state.pendingAction = { action, type, id };
    if (els.actionErr) els.actionErr.textContent = "";
    if (els.actionNote) els.actionNote.value = "";
    if (els.actionTrx) {
      els.actionTrx.value = "";
      els.actionTrx.style.display =
        action === "approve" && type === "withdraw" ? "block" : "none";
    }
    if (els.actionTitle) {
      els.actionTitle.textContent =
        (action === "approve" ? "Approve " : "Reject ") + type.toUpperCase();
    }
    if (els.actionSub) {
      els.actionSub.textContent = "Request #" + id + " · ৳ " + itemAmount(item).toFixed(2);
    }
    if (els.actionConfirm) {
      els.actionConfirm.className =
        "btn " + (action === "approve" ? "btn-approve" : "btn-reject");
    }
    els.actionModal.style.display = "flex";
  }

  function closeActionModal() {
    const els = getEls();
    state.pendingAction = null;
    if (els.actionModal) els.actionModal.style.display = "none";
  }

  function renderList() {
    const els = getEls();
    if (!els.list) return;

    const q = (els.search && els.search.value ? els.search.value : "")
      .trim()
      .toLowerCase();

    const filtered = state.allItems.filter((it) => {
      if (!q) return true;
      const hay = [
        it.id,
        it.request_id,
        it.uid,
        it.user_id,
        it.sender_number,
        it.senderNumber,
        it.bkash_number,
        it.bkashNumber,
        it.trx_id,
        it.trxId
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    els.list.replaceChildren();
    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.className = "req-meta";
      empty.textContent = "No matching wallet requests.";
      els.list.appendChild(empty);
      return;
    }

    filtered.forEach((item) => {
      const id = item.id || item.request_id || "";
      const type = String(item.type || "deposit").toLowerCase();
      const rawStatus = String(item.status || "pending").toLowerCase();
      const status =
        rawStatus === "completed" || rawStatus === "paid"
          ? "approved"
          : rawStatus === "failed" || rawStatus === "cancelled"
            ? "rejected"
            : rawStatus;

      const phone =
        item.sender_number ||
        item.senderNumber ||
        item.bkash_number ||
        item.bkashNumber ||
        "-";
      const trx = item.trx_id || item.trxId || "-";
      const uid = item.uid || item.user_id || "-";

      const card = document.createElement("div");
      card.className = "req-card";

      const main = document.createElement("div");
      main.className = "req-main";

      const top = document.createElement("div");
      top.className = "req-top";

      const amt = document.createElement("span");
      amt.className = "req-amount";
      amt.textContent = "৳ " + itemAmount(item).toFixed(2);

      const typeTag = document.createElement("span");
      typeTag.className = "tag " + (type === "withdraw" ? "withdraw" : "deposit");
      typeTag.textContent = type;

      const stTag = document.createElement("span");
      stTag.className =
        "tag " + (["approved", "rejected"].includes(status) ? status : "pending");
      stTag.textContent = status;

      top.append(amt, typeTag, stTag);

      const meta = document.createElement("div");
      meta.className = "req-meta";
      meta.textContent =
        "UID: " + uid + " · Phone: " + phone + " · TrxID: " + trx + " · #" + id;

      main.append(top, meta);
      card.appendChild(main);

      if (status === "pending" && id) {
        const actions = document.createElement("div");
        actions.className = "req-actions";

        const approveBtn = document.createElement("button");
        approveBtn.type = "button";
        approveBtn.className = "btn btn-approve";
        approveBtn.textContent = "Approve";
        approveBtn.addEventListener("click", () =>
          openActionModal("approve", type, id, item)
        );

        const rejectBtn = document.createElement("button");
        rejectBtn.type = "button";
        rejectBtn.className = "btn btn-reject";
        rejectBtn.textContent = "Reject";
        rejectBtn.addEventListener("click", () =>
          openActionModal("reject", type, id, item)
        );

        actions.append(approveBtn, rejectBtn);
        card.appendChild(actions);
      }

      els.list.appendChild(card);
    });
  }

  async function loadConsole() {
    const els = getEls();
    const adminApi = getApi();
    const seq = ++state.reqSeq;

    if (!adminApi || typeof adminApi.getRequests !== "function") {
      if (els.status) els.status.textContent = "API unavailable";
      setToast("admin-api.js is missing or getRequests() is not defined.", true);
      return;
    }

    if (els.status) els.status.textContent = "Syncing...";
    try {
      const res = await adminApi.getRequests({
        type: els.typeFilter ? els.typeFilter.value : "",
        status: els.statusFilter ? els.statusFilter.value : ""
      });
      if (seq !== state.reqSeq) return;

      const items = (res && (res.requests || res.items || res.data)) || [];
      state.allItems = Array.isArray(items) ? items : [];
      updateKPIs(state.allItems);
      renderList();
      if (els.status) els.status.textContent = state.allItems.length + " records";
      setToast("", false);

      if (typeof adminApi.getSettings === "function") {
        const settings = await adminApi.getSettings().catch(() => null);
        const bkash = settings && (settings.bkashNumber || settings.bkash_number);
        if (bkash && els.bkashInput && document.activeElement !== els.bkashInput) {
          els.bkashInput.value = bkash;
        }
      }
    } catch (err) {
      if (seq !== state.reqSeq) return;
      if (els.status) els.status.textContent = "Error";
      setToast((err && err.message) || "Failed to load requests.", true);
    }
  }

  async function submitLogin() {
    const els = getEls();
    if (els.loginMsg) els.loginMsg.textContent = "";
    if (!els.adminLoginSubmit) return;

    const email = els.adminEmail ? els.adminEmail.value.trim() : "";
    const password = els.adminPassword ? els.adminPassword.value : "";
    if (!email || !password) {
      if (els.loginMsg) els.loginMsg.textContent = "Email and password are required.";
      return;
    }

    els.adminLoginSubmit.disabled = true;
    try {
      await firebase.auth().signInWithEmailAndPassword(email, password);
    } catch (err) {
      if (els.loginMsg) {
        els.loginMsg.textContent = (err && err.message) || "Login failed.";
      }
    } finally {
      els.adminLoginSubmit.disabled = false;
    }
  }

  function bindUI() {
    if (state.uiBound) return;
    state.uiBound = true;

    const els = getEls();

    if (els.refreshBtn) els.refreshBtn.addEventListener("click", loadConsole);
    if (els.typeFilter) els.typeFilter.addEventListener("change", loadConsole);
    if (els.statusFilter) els.statusFilter.addEventListener("change", loadConsole);
    if (els.search) els.search.addEventListener("input", renderList);

    if (els.logoutBtn) {
      els.logoutBtn.addEventListener("click", async () => {
        if (window.firebase && firebase.auth) {
          await firebase.auth().signOut();
        }
      });
    }

    if (els.actionCancel) els.actionCancel.addEventListener("click", closeActionModal);
    if (els.actionModal) {
      els.actionModal.addEventListener("click", (e) => {
        if (e.target === els.actionModal) closeActionModal();
      });
    }

    if (els.actionConfirm) {
      els.actionConfirm.addEventListener("click", async () => {
        const act = state.pendingAction;
        const adminApi = getApi();
        if (!act || !adminApi) return;

        els.actionConfirm.disabled = true;
        if (els.actionErr) els.actionErr.textContent = "";

        const note = els.actionNote ? els.actionNote.value.trim() : "";
        const trx = els.actionTrx ? els.actionTrx.value.trim() : "";

        try {
          if (act.type === "withdraw") {
            if (act.action === "approve") {
              await adminApi.approveWithdraw(act.id, trx, note);
            } else {
              await adminApi.rejectWithdraw(act.id, note || "Rejected by admin");
            }
          } else {
            if (act.action === "approve") {
              await adminApi.approveDeposit(act.id, note);
            } else {
              await adminApi.rejectDeposit(act.id, note || "Rejected by admin");
            }
          }
          closeActionModal();
          setToast("Request #" + act.id + " " + act.action + "d.", false);
          await loadConsole();
        } catch (err) {
          if (els.actionErr) {
            els.actionErr.textContent = (err && err.message) || "Action failed.";
          }
        } finally {
          els.actionConfirm.disabled = false;
        }
      });
    }

    if (els.saveBkashBtn) {
      els.saveBkashBtn.addEventListener("click", async () => {
        const adminApi = getApi();
        if (!adminApi || !els.bkashInput) return;

        const num = els.bkashInput.value.trim();
        if (!/^01[3-9]\d{8}$/.test(num)) {
          setToast("Enter a valid 11-digit bKash number.", true);
          return;
        }

        els.saveBkashBtn.disabled = true;
        try {
          await adminApi.updateSettings({ bkashNumber: num });
          setToast("Settlement bKash number updated.", false);
        } catch (err) {
          setToast((err && err.message) || "Update failed.", true);
        } finally {
          els.saveBkashBtn.disabled = false;
        }
      });
    }

    if (els.adminLoginSubmit) {
      els.adminLoginSubmit.addEventListener("click", submitLogin);
    }
    if (els.adminPassword) {
      els.adminPassword.addEventListener("keydown", (e) => {
        if (e.key === "Enter") submitLogin();
      });
    }
  }

  function initAdmin() {
    bindUI();
    const els = getEls();

    if (!window.firebase || !firebase.auth) {
      if (els.status) els.status.textContent = "Firebase Auth unavailable";
      return;
    }

    firebase.auth().onAuthStateChanged((user) => {
      if (!user) {
        state.allItems = [];
        updateKPIs([]);
        renderList();
        if (els.identity) els.identity.textContent = "Signed out";
        if (els.status) els.status.textContent = "Login required";
        if (els.loginModal) els.loginModal.style.display = "flex";
        return;
      }
      if (els.identity) els.identity.textContent = user.email || user.uid;
      if (els.loginModal) els.loginModal.style.display = "none";
      loadConsole();
    });
  }

  initAdmin();
})();
