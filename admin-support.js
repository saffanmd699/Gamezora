
(function () {
  "use strict";

  if (window.gzAdminSupportLoaded) return;
  window.gzAdminSupportLoaded = true;

  const state = {
    auth: null,
    db: null,
    user: null,
    busy: false,
    tickets: []
  };

  const $ = (selector, parent = document) =>
    parent.querySelector(selector);

  const escapeText = (value) =>
    String(value == null ? "" : value);

  function timestamp(value) {
    if (!value) return "সময় পাওয়া যায়নি";

    const date = value.toDate
      ? value.toDate()
      : new Date(value);

    if (isNaN(date.getTime())) return "সময় পাওয়া যায়নি";

    return date.toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function addStyles() {
    if ($("#gzAdminSupportStyles")) return;

    const style = document.createElement("style");
    style.id = "gzAdminSupportStyles";

    style.textContent = `
      #gzAdminSupportCard {
        background: linear-gradient(135deg,#075b45,#063b35,#102d42);
        border: 1px solid #36c99b;
        color: #fff;
      }

      #gzAdminSupportCard .gz-support-card-icon {
        width: 43px;
        height: 43px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        background: linear-gradient(135deg,#1acb9a,#087653);
        font-size: 22px;
        flex-shrink: 0;
      }

      #gzAdminSupportPanel {
        display: none;
        width: 100%;
        margin-top: 14px;
        color: #eafff7;
      }

      #gzAdminSupportPanel.active {
        display: block;
      }

      .gz-support-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 14px;
        flex-wrap: wrap;
      }

      .gz-support-head h3 {
        margin: 0;
        font-size: 17px;
        color: #fff;
      }

      .gz-support-refresh {
        border: 1px solid #38c99b;
        color: #dffff3;
        background: linear-gradient(135deg,#075b45,#063b35);
        padding: 9px 15px;
        border-radius: 8px;
        font-weight: 700;
      }

      .gz-support-info {
        color: #b8d8ce;
        font-size: 12px;
        margin: 8px 0 14px;
      }

      .gz-support-ticket {
        background: linear-gradient(145deg,#123d35,#102b32);
        border: 1px solid rgba(67,205,157,.45);
        border-radius: 11px;
        padding: 13px;
        margin-bottom: 12px;
        overflow: hidden;
      }

      .gz-support-ticket-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        margin-bottom: 10px;
      }

      .gz-support-ticket-title {
        font-size: 15px;
        font-weight: 800;
        color: #fff;
        overflow-wrap: anywhere;
      }

      .gz-support-ticket-meta {
        color: #a9c9bf;
        font-size: 11px;
        margin: 5px 0;
        overflow-wrap: anywhere;
      }

      .gz-support-message {
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        background: rgba(0,0,0,.19);
        border-radius: 7px;
        padding: 10px;
        color: #e8fff6;
        font-size: 13px;
        line-height: 1.5;
        margin: 10px 0;
      }

      .gz-support-label {
        display: block;
        font-size: 12px;
        color: #c7e8dc;
        margin: 10px 0 6px;
        font-weight: 700;
      }

      .gz-support-select,
      .gz-support-reply {
        width: 100%;
        box-sizing: border-box;
        border: 1px solid #397b68;
        border-radius: 8px;
        background: #092a27;
        color: #fff;
        padding: 10px;
        font: inherit;
        font-size: 13px;
        outline: none;
      }

      .gz-support-reply {
        min-height: 85px;
        resize: vertical;
      }

      .gz-support-save {
        width: 100%;
        border: 0;
        border-radius: 8px;
        margin-top: 10px;
        padding: 11px;
        color: #102c25;
        font-weight: 900;
        background: linear-gradient(135deg,#ffe49a,#e6b84d);
      }

      .gz-support-save:disabled,
      .gz-support-refresh:disabled {
        opacity: .55;
      }

      .gz-support-status {
        font-size: 11px;
        font-weight: 800;
        padding: 5px 9px;
        border-radius: 20px;
        background: #354c43;
        color: #fff;
        text-transform: uppercase;
      }

      .gz-support-status[data-status="pending"] {
        background: #805b17;
        color: #ffe9a7;
      }

      .gz-support-status[data-status="replied"] {
        background: #075c46;
        color: #aaffdf;
      }

      .gz-support-status[data-status="closed"] {
        background: #4a4654;
        color: #e5dfff;
      }

      .gz-support-empty {
        padding: 25px 12px;
        text-align: center;
        border: 1px dashed #477c6d;
        border-radius: 10px;
        color: #b9d8ce;
        font-size: 13px;
      }

      .gz-support-error {
        color: #ffb9b9;
        font-size: 12px;
        padding: 10px 0;
      }
    `;

    document.head.appendChild(style);
  }

  function createInterface() {
    const root = $("#gzAdminFeatures");
    if (!root) return false;

    const cards = $(".gz-cards", root);
    if (!cards) return false;

    if ($("#gzAdminSupportCard")) return true;

    const card = document.createElement("button");
    card.type = "button";
    card.id = "gzAdminSupportCard";
    card.className = "gz-card";
    card.innerHTML = `
      <span class="gz-support-card-icon">🎧</span>
      <span>
        <strong>Customer Support</strong>
        <small>Review and reply to users</small>
      </span>
    `;

    cards.appendChild(card);

    const panel = document.createElement("section");
    panel.id = "gzAdminSupportPanel";
    panel.innerHTML = `
      <div class="gz-support-head">
        <h3>Customer Support Requests</h3>
        <button type="button" class="gz-support-refresh" id="gzSupportRefresh">
          Refresh
        </button>
      </div>
      <div class="gz-support-info" id="gzSupportInfo">
        Support requests will appear here.
      </div>
      <div id="gzSupportTicketList"></div>
    `;

    root.appendChild(panel);

    card.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      showSupportPanel();
    });

    $("#gzSupportRefresh").addEventListener("click", loadTickets);

    return true;
  }

  function showSupportPanel() {
    const root = $("#gzAdminFeatures");
    if (!root) return;

    root.querySelectorAll(".gz-cards .gz-card").forEach((card) => {
      card.classList.remove("active");
    });

    root.querySelectorAll(".gz-panel").forEach((panel) => {
      panel.classList.remove("active");
    });

    const supportCard = $("#gzAdminSupportCard");
    const supportPanel = $("#gzAdminSupportPanel");

    if (supportCard) supportCard.classList.add("active");
    if (supportPanel) supportPanel.classList.add("active");

    if (state.user) loadTickets();
  }

  function showMessage(message, isError) {
    const info = $("#gzSupportInfo");
    if (!info) return;

    info.textContent = message;
    info.className = isError
      ? "gz-support-info gz-support-error"
      : "gz-support-info";
  }

  async function verifyAdmin(user) {
    if (!user) return false;

    const doc = await state.db
      .collection("admins")
      .doc(user.uid)
      .get();

    return doc.exists && doc.data().role === "admin";
  }

  async function loadTickets() {
    if (state.busy) return;
    if (!state.user || !state.db) {
      showMessage("Admin login required.", true);
      return;
    }

    state.busy = true;

    const refresh = $("#gzSupportRefresh");
    if (refresh) refresh.disabled = true;

    showMessage("Loading support requests...", false);

    try {
      const snapshot = await state.db
        .collection("supportTickets")
        .get();

      state.tickets = [];

      snapshot.forEach((doc) => {
        state.tickets.push({
          id: doc.id,
          ...doc.data()
        });
      });

      state.tickets.sort((a, b) => {
        const aTime = a.createdAt && a.createdAt.toMillis
          ? a.createdAt.toMillis()
          : 0;

        const bTime = b.createdAt && b.createdAt.toMillis
          ? b.createdAt.toMillis()
          : 0;

        return bTime - aTime;
      });

      renderTickets();

      showMessage(
        "Total support requests: " + state.tickets.length,
        false
      );
    } catch (error) {
      console.error("Support ticket load error:", error);
      showMessage(
        "Could not load requests. Check admin permission and Firestore rules.",
        true
      );
    } finally {
      state.busy = false;
      if (refresh) refresh.disabled = false;
    }
  }

  function renderTickets() {
    const list = $("#gzSupportTicketList");
    if (!list) return;

    list.innerHTML = "";

    if (!state.tickets.length) {
      const empty = document.createElement("div");
      empty.className = "gz-support-empty";
      empty.textContent = "No customer support requests found.";
      list.appendChild(empty);
      return;
    }

    state.tickets.forEach((ticket) => {
      const card = document.createElement("article");
      card.className = "gz-support-ticket";

      const top = document.createElement("div");
      top.className = "gz-support-ticket-top";

      const title = document.createElement("div");
      title.className = "gz-support-ticket-title";
      title.textContent = ticket.subject || "Support Request";

      const status = document.createElement("span");
      status.className = "gz-support-status";
      status.dataset.status = ticket.status || "pending";
      status.textContent = ticket.status || "pending";

      top.append(title, status);
      card.appendChild(top);

      const uid = document.createElement("div");
      uid.className = "gz-support-ticket-meta";
      uid.textContent = "User UID: " + escapeText(ticket.uid);

      const date = document.createElement("div");
      date.className = "gz-support-ticket-meta";
      date.textContent = "Submitted: " + timestamp(ticket.createdAt);

      const message = document.createElement("div");
      message.className = "gz-support-message";
      message.textContent = ticket.message || "";

      card.append(uid, date, message);

      const replyLabel = document.createElement("label");
      replyLabel.className = "gz-support-label";
      replyLabel.textContent = "Admin Reply";

      const reply = document.createElement("textarea");
      reply.className = "gz-support-reply";
      reply.placeholder = "Write your reply to this user...";
      reply.value = ticket.adminReply || "";

      const statusLabel = document.createElement("label");
      statusLabel.className = "gz-support-label";
      statusLabel.textContent = "Request Status";

      const select = document.createElement("select");
      select.className = "gz-support-select";

      [
        ["pending", "Pending"],
        ["replied", "Replied"],
        ["closed", "Closed"]
      ].forEach(([value, label]) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        select.appendChild(option);
      });

      select.value = ["pending", "replied", "closed"].includes(ticket.status)
        ? ticket.status
        : "pending";

      const save = document.createElement("button");
      save.type = "button";
      save.className = "gz-support-save";
      save.textContent = "Save Reply & Status";

      save.addEventListener("click", () => {
        saveTicket(ticket.id, reply, select, save);
      });

      card.append(
        replyLabel,
        reply,
        statusLabel,
        select,
        save
      );

      list.appendChild(card);
    });
  }

  async function saveTicket(ticketId, replyInput, statusSelect, saveButton) {
    if (!state.user || !state.db) {
      alert("Admin login required.");
      return;
    }

    const newStatus = statusSelect.value;
    const replyText = replyInput.value.trim();

    if (!["pending", "replied", "closed"].includes(newStatus)) {
      alert("Invalid request status.");
      return;
    }

    saveButton.disabled = true;
    saveButton.textContent = "Saving...";

    try {
      const updateData = {
        status: newStatus,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedBy: state.user.uid
      };

      if (replyText) {
        updateData.adminReply = replyText;
        updateData.repliedAt =
          firebase.firestore.FieldValue.serverTimestamp();
      }

      await state.db
        .collection("supportTickets")
        .doc(ticketId)
        .update(updateData);

      saveButton.textContent = "Saved Successfully";
      await loadTickets();

    } catch (error) {
      console.error("Support update error:", error);
      alert(
        "Could not save reply. Please check Firestore rules and admin access."
      );
      saveButton.disabled = false;
      saveButton.textContent = "Save Reply & Status";
    }
  }

  async function handleAuth(user) {
    state.user = user || null;

    if (!user) {
      showMessage("Please sign in with an admin account.", true);
      return;
    }

    try {
      const allowed = await verifyAdmin(user);

      if (!allowed) {
        state.user = null;
        showMessage("Admin permission denied.", true);
        return;
      }

      const status = $("#gzAdminFeatures .gz-status");
      if (status) {
        status.textContent = "Admin Verified · Five features are ready.";
      }

      if ($("#gzAdminSupportPanel")?.classList.contains("active")) {
        loadTickets();
      }
    } catch (error) {
      console.error("Admin verification error:", error);
      showMessage("Could not verify admin account.", true);
    }
  }

  function initialize() {
    if (!window.firebase || !firebase.apps.length) {
      setTimeout(initialize, 500);
      return;
    }

    if (!createInterface()) {
      setTimeout(initialize, 300);
      return;
    }

    addStyles();

    try {
      state.auth = firebase.auth();
      state.db = firebase.firestore();

      state.auth.onAuthStateChanged(handleAuth);
    } catch (error) {
      console.error("Admin Support initialization error:", error);
      showMessage("Support feature could not initialize.", true);
    }
  }

  initialize();

})();
