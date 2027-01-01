
(function () {
  "use strict";

  const state = {
    allItems: [],
    usersById: new Map(),
    pendingAction: null,
    uiBound: false,
    reqSeq: 0,
    usersSyncing: false,
    showAll: false
  };

  function getApi() {
    return window.GameZoraAdminAPI || window.AdminAPI || null;
  }

  function getEls() {
    return {
      identity: document.getElementById("adminIdentity"),
      status: document.getElementById("adminStatus"),
      diagBanner: document.getElementById("diagBanner"),
      diagText: document.getElementById("diagText"),
      diagRetryBtn: document.getElementById("diagRetryBtn"),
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
      kpiPendingAmt: document.getElementById("kpiPendingAmt"),
      kpiApproved: document.getElementById("kpiApproved"),
      kpiApprovedAmt: document.getElementById("kpiApprovedAmt"),
      kpiRejected: document.getElementById("kpiRejected"),
      kpiRejectedAmt: document.getElementById("kpiRejectedAmt"),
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

  function setDiag(msg) {
    const els = getEls();
    if (!els.diagBanner || !els.diagText) return;

    if (!msg) {
      els.diagBanner.style.display = "none";
      els.diagText.textContent = "";
      return;
    }

    els.diagText.textContent = msg;
    els.diagBanner.style.display = "flex";
  }

  function setStatus(text, isError) {
    const els = getEls();
    if (!els.status) return;

    els.status.textContent = text;
    els.status.classList.toggle("is-error", Boolean(isError));
  }

  function setToast(msg, isErr) {
    const els = getEls();
    if (!els.toast) return;

    els.toast.textContent = msg || "";
    els.toast.style.color = isErr ? "#fda4af" : "#86efac";
  }

  function setLockToast(msg, isErr) {
    const el = document.getElementById("lockToast");
    if (!el) return;

    el.textContent = msg || "";
    el.style.color = isErr ? "#fda4af" : "#86efac";
  }

  function itemAmount(item) {
    if (
      item.amount !== undefined &&
      item.amount !== null &&
      item.amount !== ""
    ) {
      return Number(item.amount) || 0;
    }

    return Math.abs(Number(item.amount_paisa || 0) / 100);
  }

  function normalizeStatus(raw) {
    const st = String(raw || "pending").toLowerCase();

    if (st === "approved" || st === "completed" || st === "paid") {
      return "approved";
    }

    if (
      st === "rejected" ||
      st === "failed" ||
      st === "cancelled"
    ) {
      return "rejected";
    }

    return "pending";
  }

  function getTrxMap(items) {
    const counts = new Map();

    items.forEach((it) => {
      const trx = String(
        it.trx_id ||
        it.trxId ||
        it.reference_id ||
        ""
      ).trim().toUpperCase();

      if (!trx || trx === "-") return;

      counts.set(trx, (counts.get(trx) || 0) + 1);
    });

    return counts;
  }

  function updateKPIs(items) {
    const els = getEls();

    let pending = 0;
    let approved = 0;
    let rejected = 0;

    let pendingAmt = 0;
    let approvedAmt = 0;
    let rejectedAmt = 0;

    items.forEach((it) => {
      const st = normalizeStatus(it.status);
      const amt = itemAmount(it);

      if (st === "approved") {
        approved++;
        approvedAmt += amt;
      } else if (st === "rejected") {
        rejected++;
        rejectedAmt += amt;
      } else {
        pending++;
        pendingAmt += amt;
      }
    });

    if (els.kpiPending) {
      els.kpiPending.textContent = String(pending);
    }

    if (els.kpiPendingAmt) {
      els.kpiPendingAmt.textContent =
        "৳ " + Math.round(pendingAmt).toLocaleString();
    }

    if (els.kpiApproved) {
      els.kpiApproved.textContent = String(approved);
    }

    if (els.kpiApprovedAmt) {
      els.kpiApprovedAmt.textContent =
        "+৳ " + Math.round(approvedAmt).toLocaleString();
    }

    if (els.kpiRejected) {
      els.kpiRejected.textContent = String(rejected);
    }

    if (els.kpiRejectedAmt) {
      els.kpiRejectedAmt.textContent =
        "৳ " + Math.round(rejectedAmt).toLocaleString();
    }

    if (els.kpiVolume) {
      els.kpiVolume.textContent = "৳ " + approvedAmt.toFixed(2);
    }
  }

  function copyText(val, label) {
    if (!val || val === "-") return;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(val).catch(() => {});
    }

    setToast((label || "Value") + " copied: " + val, false);
  }

  function openActionModal(action, type, id, item, isDupTrx) {
    const els = getEls();

    if (!els.actionModal) return;

    state.pendingAction = { action, type, id };

    if (els.actionErr) {
      els.actionErr.textContent =
        action === "approve" && isDupTrx
          ? "Warning: This TrxID appears in multiple requests. Double-check before approving."
          : "";
    }

    if (els.actionNote) {
      els.actionNote.value = "";
    }

    if (els.actionTrx) {
      els.actionTrx.value = item.trx_id || item.trxId || "";

      els.actionTrx.style.display =
        action === "approve" && type === "withdraw"
          ? "block"
          : "none";
    }

    if (els.actionTitle) {
      els.actionTitle.textContent =
        (action === "approve" ? "Approve " : "Reject ") +
        type.toUpperCase();
    }

    if (els.actionSub) {
      const trx = item.trx_id || item.trxId || "-";

      els.actionSub.textContent =
        "Request #" +
        id +
        " · ৳ " +
        itemAmount(item).toFixed(2) +
        " · TrxID: " +
        trx;
    }

    if (els.actionConfirm) {
      els.actionConfirm.className =
        "btn " +
        (action === "approve" ? "btn-approve" : "btn-reject");

      els.actionConfirm.disabled = false;
    }

    els.actionModal.style.display = "flex";
  }

  function closeActionModal() {
    const els = getEls();

    state.pendingAction = null;

    if (els.actionModal) {
      els.actionModal.style.display = "none";
    }

    if (els.actionConfirm) {
      els.actionConfirm.disabled = false;
    }
  }

  function renderList() {
    const els = getEls();

    if (!els.list) return;

    const trxCounts = getTrxMap(state.allItems);

    const q = (
      els.search && els.search.value
        ? els.search.value
        : ""
    ).trim().toLowerCase();

    const typeVal = (
      els.typeFilter && els.typeFilter.value
        ? els.typeFilter.value
        : ""
    ).toLowerCase();

    const statusVal = (
      els.statusFilter && els.statusFilter.value
        ? els.statusFilter.value
        : ""
    ).toLowerCase();

    const filtered = state.allItems.filter((it) => {
      const type = String(
        it.type ||
        it.request_type ||
        it.requestType ||
        "deposit"
      ).toLowerCase();

      const status = normalizeStatus(it.status);

      if (typeVal && type !== typeVal) return false;
      if (statusVal && status !== statusVal) return false;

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
        it.trxId,
        it.reference_id
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return hay.includes(q);
    });

    setStatus(filtered.length + " Records found", false);

    if (els.refreshBtn) {
      els.refreshBtn.textContent = state.showAll
        ? "Show Less ↑"
        : "View All →";

      els.refreshBtn.style.display =
        filtered.length > 4 ? "inline-flex" : "none";
    }

    const visibleItems = state.showAll
      ? filtered
      : filtered.slice(0, 4);

    els.list.replaceChildren();

    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.className = "req-lines";
      empty.textContent = "No matching wallet requests.";
      els.list.appendChild(empty);
      return;
    }

    visibleItems.forEach((item) => {
      const id = item.id || item.request_id || "";

      const type = String(
        item.type ||
        item.request_type ||
        item.requestType ||
        "deposit"
      ).toLowerCase();

      const status = normalizeStatus(item.status);

      const phone =
        item.sender_number ||
        item.senderNumber ||
        item.bkash_number ||
        item.bkashNumber ||
        "-";

      const trx = String(
        item.trx_id ||
        item.trxId ||
        item.reference_id ||
        "-"
      ).trim();

      const uid = item.uid || item.user_id || "-";

      const isDupTrx =
        trx !== "-" &&
        (trxCounts.get(trx.toUpperCase()) || 0) > 1;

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
      typeTag.className =
        "tag " + (type === "withdraw" ? "withdraw" : "deposit");
      typeTag.textContent = type;

      const stTag = document.createElement("span");
      stTag.className = "tag " + status;
      stTag.textContent = status;

      top.append(amt, typeTag, stTag);

      if (isDupTrx) {
        const dupTag = document.createElement("span");
        dupTag.className = "tag dup";
        dupTag.textContent = "Duplicate TrxID";
        top.appendChild(dupTag);
      }

      const lines = document.createElement("div");
      lines.className = "req-lines";

      const line1 = document.createElement("div");
      line1.className = "req-line";
      line1.textContent =
        "UID: " + uid + (id ? " · #" + id : "");

      if (uid && uid !== "-") {
        line1.style.cursor = "pointer";

        line1.addEventListener("click", () => {
          const uidInput =
            document.getElementById("lockUidInput");

          const lockBox =
            document.getElementById("lockApplyBtn");

          if (uidInput) uidInput.value = uid;

          if (lockBox) {
            lockBox.scrollIntoView({
              behavior: "smooth",
              block: "center"
            });
          }

          setLockToast("UID filled: " + uid, false);
        });
      }

      const line2 = document.createElement("div");
      line2.className = "req-line";
      line2.textContent = "Phone: " + phone;

      const line3 = document.createElement("div");
      line3.className = "req-line";

      const trxText = document.createElement("span");
      trxText.textContent = "TrxID: " + trx;

      line3.appendChild(trxText);

      if (trx && trx !== "-") {
        const copyBtn = document.createElement("button");

        copyBtn.type = "button";
        copyBtn.className = "btn btn-mini";
        copyBtn.textContent = "Copy TrxID";

        copyBtn.addEventListener("click", () => {
          copyText(trx, "TrxID");
        });

        line3.appendChild(copyBtn);
      }

      lines.append(line1, line2, line3);
      main.append(top, lines);
      card.appendChild(main);

      if (status === "pending" && id) {
        const actions = document.createElement("div");
        actions.className = "req-actions";

        const approveBtn = document.createElement("button");
        approveBtn.type = "button";
        approveBtn.className = "btn btn-approve";
        approveBtn.textContent = "Approve";

        approveBtn.addEventListener("click", () => {
          openActionModal(
            "approve",
            type,
            id,
            item,
            isDupTrx
          );
        });

        const rejectBtn = document.createElement("button");
        rejectBtn.type = "button";
        rejectBtn.className = "btn btn-reject";
        rejectBtn.textContent = "Reject";

        rejectBtn.addEventListener("click", () => {
          openActionModal(
            "reject",
            type,
            id,
            item,
            isDupTrx
          );
        });

        actions.append(approveBtn, rejectBtn);
        card.appendChild(actions);
      }

      els.list.appendChild(card);
    });
  }

  async function loadConsole(options = {}) {
    const els = getEls();
    const adminApi = getApi();
    const seq = ++state.reqSeq;

    if (!adminApi || typeof adminApi.getRequests !== "function") {
      setStatus("API unavailable", true);

      setDiag(
        "admin-api.js is missing or getRequests() is not defined."
      );

      setToast(
        "admin-api.js is missing or getRequests() is not defined.",
        true
      );

      return;
    }

    setStatus("Syncing...", false);
    setDiag("");

    try {
      const res = await adminApi.getRequests({});

      if (seq !== state.reqSeq) return;

      const items =
        (res && (res.requests || res.items || res.data)) || [];

      state.allItems = Array.isArray(items) ? items : [];

      updateKPIs(state.allItems);

      renderList();

      if (!options.preserveToast) {
        setToast("", false);
      }

      if (typeof adminApi.getSettings === "function") {
        const settings = await adminApi
          .getSettings()
          .catch(() => null);

        const bkash =
          settings &&
          (settings.bkashNumber || settings.bkash_number);

        if (
          bkash &&
          els.bkashInput &&
          document.activeElement !== els.bkashInput
        ) {
          els.bkashInput.value = bkash;
        }
      }
    } catch (err) {
      if (seq !== state.reqSeq) return;

      const msg =
        (err && err.message) || "Failed to load requests.";

      setStatus("Error", true);
      setDiag("GET /admin/wallet/requests -> " + msg);
      setToast(msg, true);
    }
  }

  function resetAndLoadAll() {
    const els = getEls();

    if (els.search) els.search.value = "";
    if (els.typeFilter) els.typeFilter.value = "";
    if (els.statusFilter) els.statusFilter.value = "";

    state.showAll = true;

    loadConsole();
  }

  async function submitLogin() {
    const els = getEls();

    if (els.loginMsg) {
      els.loginMsg.textContent = "";
    }

    if (!els.adminLoginSubmit) return;

    const email = els.adminEmail
      ? els.adminEmail.value.trim()
      : "";

    const password = els.adminPassword
      ? els.adminPassword.value
      : "";

    if (!email || !password) {
      if (els.loginMsg) {
        els.loginMsg.textContent =
          "Email and password are required.";
      }
      return;
    }

    els.adminLoginSubmit.disabled = true;

    try {
      await firebase.auth().signInWithEmailAndPassword(
        email,
        password
      );
    } catch (err) {
      if (els.loginMsg) {
        els.loginMsg.textContent =
          (err && err.message) || "Login failed.";
      }
    } finally {
      els.adminLoginSubmit.disabled = false;
    }
  }

  const fmt = (p) =>
    "৳ " + (Number(p || 0) / 100).toFixed(2);

  const setT = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.textContent = v;
  };

  function applySelectedUserToInputs() {
    const sel = document.getElementById("lockUserSelect");
    const uidInput = document.getElementById("lockUidInput");
    const devInput = document.getElementById("lockDeviceInput");

    if (!sel) return;

    const uid = String(sel.value || "").trim();

    const chosen =
      sel.options[sel.selectedIndex] || null;

    const record = uid
      ? state.usersById.get(uid)
      : null;

    const deviceId =
      (record && (record.device_id || record.deviceId)) ||
      (chosen && chosen.dataset
        ? chosen.dataset.deviceId
        : "") ||
      "";

    if (uidInput) uidInput.value = uid;
    if (devInput) devInput.value = deviceId;

    if (uid) {
      setLockToast(
        deviceId
          ? `Selected ${uid.slice(0, 8)} · Device filled.`
          : `Selected ${uid.slice(0, 8)} (no Device ID).`,
        false
      );
    }
  }

  async function refreshTopCards() {
    const adminApi = getApi();

    if (!adminApi || typeof adminApi.getOverview !== "function") {
      setLockToast("getOverview() API পাওয়া যায়নি।", true);
      return false;
    }

    setLockToast("Syncing stats...", false);

    try {
      const d = await adminApi.getOverview();

      setT(
        "kpiTotalUsers",
        String(d.counts?.total_users ?? 0)
      );

      setT(
        "kpiActiveLockedSub",
        `Active ${d.counts?.active_users ?? 0} · Locked ${d.counts?.locked_users ?? 0}`
      );

      setT(
        "kpiOwnerProfit",
        fmt(d.personal_wallet?.available_balance_paisa)
      );

      setT(
        "kpiOwnerUidSub",
        d.owner_uid
          ? `UID: ${String(d.owner_uid).slice(0, 8)}`
          : "Owner Wallet"
      );

      setT(
        "kpiTotalWithdraw",
        fmt(
          d.totals?.total_withdraw_paisa ??
          d.withdrawals?.approved_withdraw_paisa
        )
      );

      setT(
        "kpiWithdrawCountSub",
        `${d.withdrawals?.approved_withdrawals ?? 0} approved`
      );

      setT(
        "kpiPlayersBalance",
        fmt(d.balances?.players_balance_paisa)
      );

      setT(
        "kpiNetFlowSub",
        `Net ${fmt(d.totals?.net_flow_paisa)}`
      );

      return true;
    } catch (e) {
      setLockToast(
        "Sync failed: " +
        ((e && e.message) || "Unknown error"),
        true
      );

      return false;
    }
  }

  async function loadUsersForLockPanel() {
    const adminApi = getApi();
    const sel = document.getElementById("lockUserSelect");

    if (
      !sel ||
      !adminApi ||
      typeof adminApi.getUsers !== "function"
    ) {
      return { ok: false, reason: "missing_api" };
    }

    if (state.usersSyncing) {
      return { ok: false, reason: "busy" };
    }

    state.usersSyncing = true;

    try {
      const res = await adminApi.getUsers({ limit: 150 });

      const users =
        (res && (res.users || res.items || res.data)) || [];

      const prevVal = sel.value;

      state.usersById.clear();

      sel.replaceChildren(
        new Option("Select user (auto-load)...", "")
      );

      users.forEach((u) => {
        const uid = String(
          u.uid || u.user_id || u.id || ""
        ).trim();

        if (!uid) return;

        const deviceId = String(
          u.device_id || u.deviceId || ""
        ).trim();

        state.usersById.set(uid, {
          ...u,
          uid,
          device_id: deviceId
        });

        const label = [
          u.email || u.phone || "User",
          uid.slice(0, 8),
          u.status || ""
        ]
          .filter(Boolean)
          .join(" · ");

        const opt = new Option(label, uid);
        opt.dataset.deviceId = deviceId;

        sel.appendChild(opt);
      });

      if (prevVal && state.usersById.has(prevVal)) {
        sel.value = prevVal;
        applySelectedUserToInputs();
      }

      return {
        ok: true,
        count: state.usersById.size
      };
    } catch (e) {
      const msg = String(
        (e && e.message) || "error"
      );

      const isNotFound =
        msg.toLowerCase().includes("not found") ||
        msg.includes("404");

      return {
        ok: false,
        reason: isNotFound ? "404" : msg
      };
    } finally {
      state.usersSyncing = false;
    }
  }

  async function syncAllLockPanel() {
    const statsOk = await refreshTopCards();
    const usersRes = await loadUsersForLockPanel();

    if (statsOk && usersRes.ok) {
      setLockToast(
        `Stats synced · ${usersRes.count} users loaded.`,
        false
      );
      return;
    }

    if (statsOk && usersRes.reason === "404") {
      setLockToast(
        "Stats synced. (/admin/users 404 — tap UID on card or enter manually)",
        false
      );
      return;
    }

    if (
      statsOk &&
      usersRes.reason &&
      usersRes.reason !== "busy"
    ) {
      setLockToast(
        `Stats synced. (Users: ${usersRes.reason})`,
        false
      );
    }
  }

  function bindUI() {
    if (state.uiBound) return;

    state.uiBound = true;

    const els = getEls();

    if (els.refreshBtn) {
      els.refreshBtn.addEventListener("click", () => {
        if (state.showAll) {
          const scrollY = window.scrollY;

          state.showAll = false;
          renderList();

          requestAnimationFrame(() => {
            window.scrollTo(0, scrollY);
          });

          return;
        }

        resetAndLoadAll();
      });
    }

    if (els.diagRetryBtn) {
      els.diagRetryBtn.addEventListener(
        "click",
        loadConsole
      );
    }

    if (els.typeFilter) {
      els.typeFilter.addEventListener("change", renderList);
    }

    if (els.statusFilter) {
      els.statusFilter.addEventListener("change", renderList);
    }

    if (els.search) {
      els.search.addEventListener("input", renderList);
    }

    const lockSel =
      document.getElementById("lockUserSelect");

    if (lockSel) {
      lockSel.addEventListener(
        "change",
        applySelectedUserToInputs
      );

      lockSel.addEventListener(
        "input",
        applySelectedUserToInputs
      );
    }

    document
      .getElementById("syncStatsBtn")
      ?.addEventListener("click", syncAllLockPanel);

    document
      .getElementById("lockApplyBtn")
      ?.addEventListener("click", async () => {
        const adminApi = getApi();

        const user_id =
          document.getElementById("lockUidInput")
            ?.value.trim() || "";

        const device_id =
          document.getElementById("lockDeviceInput")
            ?.value.trim() || "";

        const reason =
          document.getElementById("lockReasonInput")
            ?.value.trim() || "";

        const action =
          document.getElementById("lockActionSelect")
            ?.value || "lock";

        if (!user_id) {
          setLockToast("User UID দিন।", true);
          return;
        }

        if (
          (action === "lock" || action === "block") &&
          !reason
        ) {
          setLockToast("Lock/Block-এর কারণ দিন।", true);
          return;
        }

        if (
          !adminApi ||
          typeof adminApi.setUserStatus !== "function"
        ) {
          setLockToast("Admin API ready নয়।", true);
          return;
        }

        try {
          const res = await adminApi.setUserStatus({
            user_id,
            device_id,
            action,
            reason
          });

          setLockToast(
            `Done: ${user_id} -> ${res.status || action}`,
            false
          );

          await syncAllLockPanel();
        } catch (e) {
          setLockToast(
            (e && e.message) || "Failed",
            true
          );
        }
      });

    if (els.logoutBtn) {
      els.logoutBtn.addEventListener("click", async () => {
        if (window.firebase && firebase.auth) {
          await firebase.auth().signOut();
        }
      });
    }

    if (els.actionCancel) {
      els.actionCancel.addEventListener(
        "click",
        closeActionModal
      );
    }

    if (els.actionModal) {
      els.actionModal.addEventListener("click", (e) => {
        if (e.target === els.actionModal) {
          closeActionModal();
        }
      });
    }

    if (els.actionConfirm) {
      els.actionConfirm.addEventListener(
        "click",
        async () => {
          const act = state.pendingAction;
          const adminApi = getApi();

          if (!act || !adminApi) return;

          if (els.actionConfirm.disabled) return;

          els.actionConfirm.disabled = true;

          if (els.actionErr) {
            els.actionErr.textContent = "";
          }

          const note = els.actionNote
            ? els.actionNote.value.trim()
            : "";

          const trx = els.actionTrx
            ? els.actionTrx.value.trim()
            : "";

          try {
            if (act.type === "withdraw") {
              if (act.action === "approve") {
                await adminApi.approveWithdraw(
                  act.id,
                  trx,
                  note
                );
              } else {
                await adminApi.rejectWithdraw(
                  act.id,
                  note || "Rejected by admin"
                );
              }
            } else {
              if (act.action === "approve") {
                await adminApi.approveDeposit(
                  act.id,
                  note
                );
              } else {
                await adminApi.rejectDeposit(
                  act.id,
                  note || "Rejected by admin"
                );
              }
            }

            closeActionModal();

            await loadConsole({ preserveToast: true });

            const actionText =
              act.action === "approve"
                ? "approved"
                : "rejected";

            setToast(
              "Request #" + act.id + " " + actionText + " successfully.",
              false
            );

            await syncAllLockPanel();
          } catch (err) {
            if (els.actionErr) {
              els.actionErr.textContent =
                (err && err.message) || "Action failed.";
            }

            els.actionConfirm.disabled = false;
          }
        }
      );
    }

    if (els.saveBkashBtn) {
      els.saveBkashBtn.addEventListener(
        "click",
        async () => {
          const adminApi = getApi();

          if (!adminApi || !els.bkashInput) return;

          const num = els.bkashInput.value
            .replace(/\D/g, "")
            .slice(0, 11);

          els.bkashInput.value = num;

          if (!/^01[3-9]\d{8}$/.test(num)) {
            setToast(
              "Enter a valid 11-digit bKash number.",
              true
            );
            return;
          }

          els.saveBkashBtn.disabled = true;

          try {
            await adminApi.updateSettings({
              bkashNumber: num
            });

            setToast(
              "Settlement bKash number updated.",
              false
            );
          } catch (err) {
            setToast(
              (err && err.message) || "Update failed.",
              true
            );
          } finally {
            els.saveBkashBtn.disabled = false;
          }
        }
      );
    }

    if (els.adminLoginSubmit) {
      els.adminLoginSubmit.addEventListener(
        "click",
        submitLogin
      );
    }

    if (els.adminPassword) {
      els.adminPassword.addEventListener(
        "keydown",
        (e) => {
          if (e.key === "Enter") {
            submitLogin();
          }
        }
      );
    }
  }

  function initAdmin() {
    bindUI();

    const els = getEls();

    if (!window.firebase || !firebase.auth) {
      setStatus("Firebase Auth unavailable", true);
      return;
    }

    firebase.auth().onAuthStateChanged((user) => {
      if (!user) {
        state.allItems = [];
        state.showAll = false;

        updateKPIs([]);
        renderList();

        if (els.identity) {
          els.identity.textContent = "Signed out";
        }

        setStatus("Login required", false);

        if (els.loginModal) {
          els.loginModal.style.display = "flex";
        }

        return;
      }

      if (els.identity) {
        els.identity.textContent = user.email || user.uid;
      }

      if (els.loginModal) {
        els.loginModal.style.display = "none";
      }

      state.showAll = false;

      loadConsole();
      syncAllLockPanel();
    });
  }

  initAdmin();
})();
