(function () {
  "use strict";

  const state = {
    db: null,
    auth: null,
    admin: null,
    busy: false,
    authVersion: 0,
    editing: null
  };

  const $ = (id) => document.getElementById(id);

  const SERVER_TIME = () =>
    firebase.firestore.FieldValue.serverTimestamp();

  function toast(message, error = false) {
    let el = $("gzAdminFeatureToast");

    if (!el) {
      el = document.createElement("div");
      el.id = "gzAdminFeatureToast";
      document.body.appendChild(el);
    }

    el.textContent = message;
    el.style.cssText =
      "position:fixed;bottom:85px;left:50%;transform:translateX(-50%);" +
      "z-index:999999;padding:12px 18px;" +
      "background:" + (error
        ? "linear-gradient(110deg,#ff795e,#b83265,#542080)"
        : "linear-gradient(110deg,#18c9a5,#176fce,#d49a35)") +
      ";color:#fff;font-size:13px;max-width:90%;text-align:center;" +
      "border:1px solid #d8bd7b;border-radius:5px;";

    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.remove(), 3500);
  }

  function text(value) {
    return String(value == null ? "" : value);
  }

  function dateText(value) {
    if (!value) return "Waiting for timestamp";

    const date = value.toDate
      ? value.toDate()
      : new Date(value);

    return isNaN(date.getTime())
      ? "Unknown date"
      : date.toLocaleString();
  }

  function money(value) {
    return "৳" + Number(value || 0).toFixed(2);
  }

  function requireAdmin() {
    if (!state.admin || !state.db) {
      throw new Error("Admin login বা permission পাওয়া যায়নি।");
    }
  }

  async function verifyTargetUser(uid) {
    requireAdmin();

    uid = text(uid).trim();

    if (!uid) throw new Error("User UID লিখুন।");

    const doc = await state.db
      .collection("Users")
      .doc(uid)
      .get();

    if (!doc.exists) {
      throw new Error("এই UID-এর User পাওয়া যায়নি।");
    }

    return doc.data();
  }

  function addStyles() {
    if ($("gzAdminFeatureStyles")) return;

    const style = document.createElement("style");
    style.id = "gzAdminFeatureStyles";

    style.textContent = `
      body {
        background:
          radial-gradient(ellipse at 50% 0%,rgba(0,120,91,.30),transparent 48%),
          linear-gradient(180deg,#061b1b 0%,#07111e 38%,#050a14 100%);
        background-attachment:fixed;
      }

      #gzAdminFeatures {
        margin:20px 12px 115px;
        padding:13px;
        background:
          linear-gradient(160deg,rgba(10,24,35,.97),rgba(5,12,24,.99)) padding-box,
          linear-gradient(135deg,#f4d58b 0%,#168b70 35%,#3979bd 70%,#f4d58b 100%) border-box;
        color:#edf5ff;
        border:1px solid transparent;
        border-radius:10px;
        font-family:Arial,sans-serif;
        box-shadow:0 10px 35px rgba(0,0,0,.45),0 0 18px rgba(20,170,125,.16);
      }

      #gzAdminFeatures .gz-head {
        padding:3px 0 11px;
        border-bottom:1px solid rgba(68,155,126,.35);
        margin-bottom:11px;
      }

      #gzAdminFeatures .gz-head h2 {
        margin:0 0 5px;
        color:#f0d99e;
        font-size:18px;
        letter-spacing:.4px;
        font-weight:800;
      }

      #gzAdminFeatures .gz-subtitle {
        color:#a9c1c8;
        font-size:11px;
        line-height:1.5;
      }

      #gzAdminFeatures .gz-status {
        padding:8px 9px;
        margin-bottom:10px;
        background:linear-gradient(110deg,#102c29,#102033);
        border:1px solid rgba(50,177,137,.28);
        border-left:3px solid #d8bd7b;
        border-radius:5px;
        color:#d8e9e8;
        font-size:11px;
      }

      #gzAdminFeatures .gz-cards {
        display:grid;
        grid-template-columns:repeat(2,minmax(0,1fr));
        gap:8px;
        margin-bottom:10px;
      }

      #gzAdminFeatures .gz-card {
        min-width:0;
        min-height:57px;
        height:57px;
        padding:6px 7px;
        display:flex;
        align-items:center;
        gap:7px;
        text-align:left;
        border:1px solid rgba(255,255,255,.25);
        border-radius:6px;
        color:#fff;
        cursor:pointer;
        position:relative;
        overflow:hidden;
        box-shadow:0 4px 10px rgba(0,0,0,.30),inset 0 1px 0 rgba(255,255,255,.20);
        transition:transform .15s,filter .15s;
      }

      #gzAdminFeatures .gz-card::after {
        content:"";
        position:absolute;
        width:48px;
        height:48px;
        right:-19px;
        top:-20px;
        border-radius:50%;
        background:rgba(255,255,255,.12);
        pointer-events:none;
      }

      #gzAdminFeatures .gz-card:active {
        transform:scale(.97);
      }

      #gzAdminFeatures .gz-card.active {
        outline:1px solid #ffe6a3;
        outline-offset:1px;
        filter:brightness(1.10);
        box-shadow:0 0 13px rgba(232,205,139,.25),0 4px 10px rgba(0,0,0,.30);
      }

      #gzAdminFeatures .gz-card .gz-card-icon {
        display:flex;
        align-items:center;
        justify-content:center;
        flex:0 0 23px;
        width:23px;
        height:23px;
        border-radius:50%;
        font-size:13px;
        font-weight:bold;
        color:#fff;
        background:rgba(0,0,0,.22);
        border:1px solid rgba(255,255,255,.30);
        position:relative;
        z-index:1;
      }

      #gzAdminFeatures .gz-card strong {
        display:block;
        font-size:10px;
        line-height:1.25;
        margin:0 0 3px;
        font-weight:800;
        position:relative;
        z-index:1;
        overflow-wrap:anywhere;
      }

      #gzAdminFeatures .gz-card small {
        display:block;
        font-size:8px;
        line-height:1.25;
        color:#fff;
        opacity:.95;
        position:relative;
        z-index:1;
      }

      #gzAdminFeatures .gz-card-notice {
        background:linear-gradient(115deg,#20d6a0 0%,#078b62 50%,#034536 100%);
        border:1px solid #65f2c5;
        box-shadow:0 0 12px rgba(32,214,160,.30);
      }

      #gzAdminFeatures .gz-card-gift {
        background:linear-gradient(115deg,#69c8ff 0%,#167edb 50%,#092d70 100%);
        border:1px solid #8bd6ff;
        box-shadow:0 0 12px rgba(54,168,245,.30);
      }

      #gzAdminFeatures .gz-card-coupon {
        background:linear-gradient(115deg,#d09aff 0%,#8549dc 50%,#38146f 100%);
        border:1px solid #d7b5ff;
        box-shadow:0 0 12px rgba(155,117,245,.30);
      }

      #gzAdminFeatures .gz-card-stats {
        background:linear-gradient(115deg,#ffe18a 0%,#e49a27 50%,#78350f 100%);
        border:1px solid #ffe6a3;
        box-shadow:0 0 12px rgba(244,189,85,.30);
      }

      #gzAdminFeatures .gz-panel {
        display:none;
        padding:10px 0 0;
        background:transparent;
        border:0;
        border-top:1px solid rgba(76,139,122,.35);
      }

      #gzAdminFeatures .gz-panel.active {
        display:block;
      }

      #gzAdminFeatures .gz-panel h3 {
        color:#f0d99e;
        font-size:14px;
        margin:0 0 8px;
        font-weight:800;
      }

      #gzAdminFeatures .gz-help {
        color:#b2c5d1;
        font-size:11px;
        line-height:1.6;
        margin:0 0 10px;
      }

      #gzAdminFeatures label {
        display:block;
        color:#d4e0e9;
        font-size:11px;
        font-weight:600;
        margin:10px 0 5px;
      }

      #gzAdminFeatures input,
      #gzAdminFeatures textarea,
      #gzAdminFeatures select {
        display:block;
        width:100%;
        box-sizing:border-box;
        padding:10px;
        background:#070f1c;
        border:1px solid #34495e;
        border-radius:5px;
        color:#fff;
        font-size:13px;
        outline:none;
      }

      #gzAdminFeatures input:focus,
      #gzAdminFeatures textarea:focus,
      #gzAdminFeatures select:focus {
        border-color:#d8bd7b;
        box-shadow:0 0 0 2px rgba(216,189,123,.10);
      }

      #gzAdminFeatures textarea {
        min-height:70px;
        resize:vertical;
      }

      /* Three different colours inside each premium button */
      #gzAdminFeatures .gz-submit {
        width:100%;
        margin-top:11px;
        padding:11px;
        color:#fff;
        font-size:12px;
        font-weight:800;
        border:1px solid rgba(255,255,255,.55);
        border-radius:5px;
        cursor:pointer;
        box-shadow:0 4px 12px rgba(0,0,0,.30),inset 0 1px 0 rgba(255,255,255,.25);
        transition:transform .15s,filter .15s;
      }

      #gzAdminFeatures .gz-submit:active {
        transform:scale(.98);
        filter:brightness(1.15);
      }

      #gzAdminFeatures #gzNoticeSubmit {
        background:linear-gradient(105deg,#08a879 0%,#1769b7 52%,#d49b32 100%);
        border-color:#75e6c6;
      }

      #gzAdminFeatures #gzGiftSubmit {
        background:linear-gradient(105deg,#147bd1 0%,#12a9c1 52%,#e0a43c 100%);
        border-color:#8bd6ff;
      }

      #gzAdminFeatures #gzCouponSubmit {
        background:linear-gradient(105deg,#7541c8 0%,#d34b9a 52%,#287fca 100%);
        border-color:#d7b5ff;
      }

      #gzAdminFeatures #gzStatsSubmit {
        background:linear-gradient(105deg,#d69a27 0%,#218b65 52%,#2675bd 100%);
        border-color:#ffe6a3;
      }

      #gzAdminFeatures .gz-cancel {
        background:linear-gradient(105deg,#6b7280 0%,#334155 52%,#172033 100%);
        border-color:#a9c1d2;
      }

      #gzAdminFeatures .gz-panel .gz-load-button {
        background:linear-gradient(105deg,#178c83 0%,#2166ad 52%,#8c55bd 100%);
        border-color:#80d8df;
      }

      #gzAdminFeatures .gz-record {
        padding:10px;
        margin-top:8px;
        background:linear-gradient(140deg,#0c1b29,#0a1421);
        border:1px solid #344b5b;
        border-left:3px solid #d8bd7b;
        border-radius:5px;
        overflow-wrap:anywhere;
      }

      #gzAdminFeatures .gz-record strong {
        display:block;
        color:#f0d99e;
        font-size:12px;
      }

      #gzAdminFeatures .gz-record p {
        color:#c4d6e2;
        font-size:11px;
        line-height:1.6;
        white-space:pre-wrap;
        margin:6px 0 0;
      }

      #gzAdminFeatures .gz-record-actions {
        display:flex;
        gap:7px;
        margin-top:10px;
      }

      #gzAdminFeatures .gz-record-actions button {
        flex:1;
        padding:9px 6px;
        border-radius:5px;
        border:1px solid rgba(255,255,255,.30);
        color:#fff;
        font-size:11px;
        font-weight:800;
        cursor:pointer;
        box-shadow:0 3px 9px rgba(0,0,0,.30),inset 0 1px 0 rgba(255,255,255,.20);
        transition:transform .15s,filter .15s;
      }

      #gzAdminFeatures .gz-record-actions button:active {
        transform:scale(.97);
        filter:brightness(1.15);
      }

      #gzAdminFeatures .gz-edit-offer {
        background:linear-gradient(105deg,#168dce 0%,#6551c7 52%,#c14d9b 100%);
        border-color:#8bd6ff;
      }

      #gzAdminFeatures .gz-delete-offer {
        background:linear-gradient(105deg,#ff8a75 0%,#d64242 52%,#701c35 100%);
        border-color:#ffaaa0;
      }

      #gzAdminFeatures .gz-muted {
        color:#a8bac9;
        font-size:11px;
        line-height:1.5;
      }

      #gzAdminFeatures .gz-loading {
        color:#e8cd8b;
        padding:10px 0;
        font-size:11px;
      }

      #gzAdminFeatures button:disabled {
        opacity:.5;
        cursor:not-allowed;
      }

      @media(max-width:360px) {
        #gzAdminFeatures {
          padding:10px;
          margin-left:8px;
          margin-right:8px;
        }

        #gzAdminFeatures .gz-card {
          min-height:52px;
          height:52px;
          padding:5px;
          gap:5px;
        }

        #gzAdminFeatures .gz-card .gz-card-icon {
          flex-basis:20px;
          width:20px;
          height:20px;
          font-size:11px;
        }

        #gzAdminFeatures .gz-card strong {
          font-size:9px;
        }

        #gzAdminFeatures .gz-card small {
          font-size:7px;
        }
      }
    `;

    document.head.appendChild(style);
  }

  function createInterface() {
    if ($("gzAdminFeatures")) return;

    const root = document.createElement("section");
    root.id = "gzAdminFeatures";

    root.innerHTML = `
      <div class="gz-head">
        <h2>GAMEZORA ADMIN STUDIO</h2>
        <div class="gz-subtitle">
          Premium Control Center · User Management
        </div>
      </div>

      <div id="gzFeatureStatus" class="gz-status">
        Checking Admin permission...
      </div>

      <div class="gz-cards">
        <button type="button" class="gz-card gz-card-notice active" data-tab="notifications">
          <span class="gz-card-icon">♢</span>
          <span><strong>Global Notifications</strong><small>Send updates to all users</small></span>
        </button>

        <button type="button" class="gz-card gz-card-gift" data-tab="gifts">
          <span class="gz-card-icon">✧</span>
          <span><strong>Gifts & Bonus</strong><small>Publish offers to all users</small></span>
        </button>

        <button type="button" class="gz-card gz-card-coupon" data-tab="coupons">
          <span class="gz-card-icon">◇</span>
          <span><strong>Top-Up Coupons</strong><small>Create user-specific coupons</small></span>
        </button>

        <button type="button" class="gz-card gz-card-stats" data-tab="statistics">
          <span class="gz-card-icon">▥</span>
          <span><strong>Game Statistics</strong><small>View and record game data</small></span>
        </button>
      </div>

      <div class="gz-panel active" id="gzPanelNotifications">
        <h3>Global Notifications</h3>
        <p class="gz-help">
          এখানে পাঠানো নোটিফিকেশন সব লগইন করা ব্যবহারকারীর কাছে দেখা যাবে।
          প্রত্যেক ব্যবহারকারীর Read/Unread অবস্থা আলাদা থাকবে।
        </p>

        <form id="gzNotificationForm">
          <label>Notification Title</label>
          <input id="gzNoticeTitle" maxlength="100" placeholder="Enter notification title" required>

          <label>Notification Message</label>
          <textarea id="gzNoticeMessage" maxlength="2000" placeholder="Write your message..." required></textarea>

          <button class="gz-submit" id="gzNoticeSubmit" type="submit">Publish Notification</button>
          <button class="gz-submit gz-cancel" id="gzNoticeCancel" type="button" hidden>Cancel Edit</button>
        </form>

        <h3 style="margin-top:20px">Recent Notifications</h3>
        <div id="gzNoticeList" class="gz-muted">Loading...</div>
      </div>

      <div class="gz-panel" id="gzPanelGifts">
        <h3>Global Bonus Offers</h3>
        <p class="gz-help">
          এখানে Bonus Offer তৈরি ও প্রকাশ করুন। কোনো User UID প্রয়োজন নেই।
        </p>

        <form id="gzGiftForm">
          <input type="hidden" id="gzOfferId">

          <label>Offer Title</label>
          <input id="gzGiftTitle" maxlength="100" placeholder="Example: Special Welcome Bonus" required>

          <label>Offer Description</label>
          <textarea id="gzGiftDescription" maxlength="2000" placeholder="Write offer details..." required></textarea>

          <label>Button Text</label>
          <input id="gzGiftButtonText" maxlength="40" placeholder="Example: Claim Now" required>

          <button class="gz-submit" id="gzGiftSubmit" type="submit">Publish Offer</button>
          <button class="gz-submit gz-cancel" id="gzOfferCancel" type="button" hidden>Cancel Edit</button>
        </form>

        <h3 style="margin-top:20px">Published Offers</h3>
        <div id="gzGiftList" class="gz-muted">Loading offers...</div>
      </div>

      <div class="gz-panel" id="gzPanelCoupons">
        <h3>Top-Up Coupons</h3>
        <p class="gz-help">একটি Coupon নির্দিষ্ট UID-এর অধীনে তৈরি হবে।</p>

        <form id="gzCouponForm">
          <label>Coupon Code</label>
          <input id="gzCouponCode" maxlength="40" placeholder="Example: GZ100" required>

          <label>Target User UID</label>
          <input id="gzCouponUid" placeholder="Exact Firebase UID" required>

          <label>Coupon Amount (BDT)</label>
          <input id="gzCouponAmount" type="number" min="0.01" step="0.01" required>

          <label>Minimum Top-Up (BDT)</label>
          <input id="gzCouponMinimum" type="number" min="0" step="0.01" value="0" required>

          <label>Expiry Date (Optional)</label>
          <input id="gzCouponExpiry" type="date">

          <button class="gz-submit" id="gzCouponSubmit" type="submit">Create & Assign Coupon</button>
          <button class="gz-submit gz-cancel" id="gzCouponCancel" type="button" hidden>Cancel Edit</button>
        </form>

        <h3 style="margin-top:18px">Assigned Coupons</h3>
        <div id="gzCouponList" class="gz-muted">Enter a UID to load coupons.</div>
      </div>

      <div class="gz-panel" id="gzPanelStatistics">
        <h3>Game Statistics</h3>
        <p class="gz-help">
          নির্দিষ্ট UID-এর Game Statistics রেকর্ড দেখুন এবং নতুন রেকর্ড যোগ করুন।
        </p>

        <div>
          <label>Target User UID</label>
          <input id="gzStatsUid" placeholder="Exact Firebase UID">

          <button type="button" class="gz-submit gz-load-button" id="gzLoadStats">Load Statistics</button>
        </div>

        <form id="gzStatsForm">
          <label>Game Name</label>
          <input id="gzGameName" maxlength="80" placeholder="Example: Wingo" required>

          <label>Total Rounds</label>
          <input id="gzRounds" type="number" min="0" step="1" value="0" required>

          <label>Total Bet (BDT)</label>
          <input id="gzTotalBet" type="number" min="0" step="0.01" value="0" required>

          <label>Total Win (BDT)</label>
          <input id="gzTotalWin" type="number" min="0" step="0.01" value="0" required>

          <label>Note</label>
          <textarea id="gzStatsNote" maxlength="500" placeholder="Optional note"></textarea>

          <button class="gz-submit" id="gzStatsSubmit" type="submit">Add Statistics Record</button>
          <button class="gz-submit gz-cancel" id="gzStatsCancel" type="button" hidden>Cancel Edit</button>
        </form>

        <h3 style="margin-top:18px">Statistics Records</h3>
        <div id="gzStatsList" class="gz-muted">Enter a UID to load records.</div>
      </div>
    `;

    const nav = document.querySelector(".bottom-nav, .admin-bottom-nav");

    if (nav && nav.parentNode) {
      nav.parentNode.insertBefore(root, nav);
    } else {
      document.body.appendChild(root);
    }

    bindEvents();
  }

  function showTab(tab) {
    const valid = ["notifications", "gifts", "coupons", "statistics"];
    if (!valid.includes(tab)) return;

    document.querySelectorAll("#gzAdminFeatures .gz-card")
      .forEach((card) => {
        card.classList.toggle("active", card.dataset.tab === tab);
      });

    document.querySelectorAll("#gzAdminFeatures .gz-panel")
      .forEach((panel) => panel.classList.remove("active"));

    const panel = $("gzPanel" + tab.charAt(0).toUpperCase() + tab.slice(1));
    if (panel) panel.classList.add("active");
  }

  function setBusy(value) {
    state.busy = value;

    document.querySelectorAll("#gzAdminFeatures button[type='submit']")
      .forEach((button) => {
        button.disabled = value;
      });
  }

  async function runTask(task) {
    if (state.busy) return;

    setBusy(true);

    try {
      requireAdmin();
      await task();
    } catch (error) {
      console.error("Admin Studio:", error);
      toast(error.message || "কাজটি সম্পন্ন হয়নি।", true);
    } finally {
      setBusy(false);
    }
  }

  function renderRecords(containerId, records, options) {
    const container = $(containerId);
    if (!container) return;

    options = options || {};
    container.innerHTML = "";

    if (!records.length) {
      container.textContent = "No records found.";
      container.className = "gz-muted";
      return;
    }

    container.className = "";

    records.forEach((record) => {
      const item = document.createElement("div");
      item.className = "gz-record";

      const title = document.createElement("strong");
      title.textContent =
        record.title ||
        record.code ||
        record.gameName ||
        "Record";

      const details = document.createElement("p");
      const lines = [];

      if (record.message) lines.push(record.message);
      if (record.description) lines.push(record.description);
      if (record.note) lines.push("Note: " + record.note);
      if (record.amount != null) lines.push("Amount: " + money(record.amount));
      if (record.minimumTopup != null) lines.push("Minimum Top-Up: " + money(record.minimumTopup));
      if (record.status) lines.push("Status: " + record.status);
      if (record.rounds != null) lines.push("Rounds: " + record.rounds);
      if (record.totalBet != null) lines.push("Total Bet: " + money(record.totalBet));
      if (record.totalWin != null) lines.push("Total Win: " + money(record.totalWin));
      if (record.netResult != null) lines.push("Net Result: " + money(record.netResult));
      if (record.expiresAt) lines.push("Expires: " + record.expiresAt);
      if (record.createdAt) lines.push("Created: " + dateText(record.createdAt));

      details.textContent = lines.join("\n");
      item.append(title, details);

      if (options.onEdit || options.onDelete) {
        const actions = document.createElement("div");
        actions.className = "gz-record-actions";

        if (options.onEdit) {
          const editButton = document.createElement("button");
          editButton.type = "button";
          editButton.className = "gz-edit-offer";
          editButton.textContent = "Edit";

          editButton.addEventListener("click", () => {
            if (state.busy) return;
            options.onEdit(record);
          });

          actions.appendChild(editButton);
        }

        if (options.onDelete) {
          const deleteButton = document.createElement("button");
          deleteButton.type = "button";
          deleteButton.className = "gz-delete-offer";
          deleteButton.textContent = "Delete";

          deleteButton.addEventListener("click", () => {
            if (state.busy) return;

            if (!confirm(options.confirmText || "এই রেকর্ডটি স্থায়ীভাবে Delete করবেন?")) {
              return;
            }

            runTask(async () => {
              await options.onDelete(record);
              toast(options.deleteMessage || "রেকর্ড Delete করা হয়েছে।");
              if (options.reload) await options.reload();
            });
          });

          actions.appendChild(deleteButton);
        }

        item.appendChild(actions);
      }

      container.appendChild(item);
    });
  }

  async function loadNotifications() {
    requireAdmin();

    const container = $("gzNoticeList");
    container.textContent = "Loading notifications...";

    const snapshot = await state.db
      .collection("notifications")
      .orderBy("createdAt", "desc")
      .limit(50)
      .get();

    const records = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data()
    }));

    renderRecords("gzNoticeList", records, {
      onEdit: editNotification,
      onDelete: (record) =>
        state.db.collection("notifications").doc(record.id).delete(),
      reload: loadNotifications,
      confirmText: "এই Notification স্থায়ীভাবে Delete করবেন?",
      deleteMessage: "Notification Delete করা হয়েছে।"
    });
  }

  async function loadUserCollection(uid, collectionName, containerId) {
    const snapshot = await state.db
      .collection("Users")
      .doc(uid)
      .collection(collectionName)
      .orderBy("createdAt", "desc")
      .limit(100)
      .get();

    const records = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data()
    }));

    const isCoupon = collectionName === "coupons";

    renderRecords(containerId, records, {
      onEdit: isCoupon
        ? (record) => editCoupon(record, uid)
        : (record) => editStatistics(record, uid),

      onDelete: (record) =>
        state.db.collection("Users")
          .doc(uid)
          .collection(collectionName)
          .doc(record.id)
          .delete(),

      reload: () => loadUserCollection(uid, collectionName, containerId),
      confirmText: isCoupon
        ? "এই Coupon স্থায়ীভাবে Delete করবেন?"
        : "এই Statistics Record স্থায়ীভাবে Delete করবেন?",
      deleteMessage: isCoupon
        ? "Coupon Delete করা হয়েছে।"
        : "Statistics Record Delete করা হয়েছে।"
    });
  }

  async function loadGiftRecords() {
    requireAdmin();

    const container = $("gzGiftList");
    container.textContent = "Loading offers...";

    const snapshot = await state.db
      .collection("globalOffers")
      .orderBy("createdAt", "desc")
      .limit(100)
      .get();

    const records = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data()
    }));

    renderGlobalOffers(records);
  }

  function renderGlobalOffers(records) {
    const container = $("gzGiftList");
    if (!container) return;

    container.innerHTML = "";

    if (!records.length) {
      container.textContent = "এখনো কোনো Offer প্রকাশ করা হয়নি।";
      container.className = "gz-muted";
      return;
    }

    container.className = "";

    records.forEach((record) => {
      const item = document.createElement("div");
      item.className = "gz-record";

      const title = document.createElement("strong");
      title.textContent = record.title || "Untitled Offer";

      const details = document.createElement("p");
      details.textContent =
        (record.description || "") +
        "\nButton: " + (record.buttonText || "Claim Now") +
        "\nStatus: " + (record.active === false ? "Inactive" : "Published") +
        "\nCreated: " + dateText(record.createdAt);

      const actions = document.createElement("div");
      actions.className = "gz-record-actions";

      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.className = "gz-edit-offer";
      editButton.textContent = "Edit";

      editButton.addEventListener("click", () => {
        if (state.busy) return;

        $("gzOfferId").value = record.id;
        $("gzGiftTitle").value = record.title || "";
        $("gzGiftDescription").value = record.description || "";
        $("gzGiftButtonText").value = record.buttonText || "";

        $("gzGiftSubmit").textContent = "Update Offer";
        $("gzOfferCancel").hidden = false;

        $("gzGiftForm").scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
      });

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "gz-delete-offer";
      deleteButton.textContent = "Delete";

      deleteButton.addEventListener("click", () => {
        if (state.busy) return;
        if (!confirm("এই Offer স্থায়ীভাবে Delete করবেন?")) return;

        runTask(async () => {
          await state.db.collection("globalOffers").doc(record.id).delete();
          toast("Offer Delete করা হয়েছে।");
          await loadGiftRecords();
        });
      });

      actions.append(editButton, deleteButton);
      item.append(title, details, actions);
      container.appendChild(item);
    });
  }

  function resetOfferForm() {
    $("gzGiftForm").reset();
    $("gzOfferId").value = "";
    $("gzGiftSubmit").textContent = "Publish Offer";
    $("gzOfferCancel").hidden = true;
  }

  function resetNotificationForm() {
    $("gzNotificationForm").reset();
    state.editing = null;
    $("gzNoticeSubmit").textContent = "Publish Notification";
    $("gzNoticeCancel").hidden = true;
  }

  function resetCouponForm() {
    $("gzCouponCode").value = "";
    $("gzCouponAmount").value = "";
    $("gzCouponMinimum").value = "0";
    $("gzCouponExpiry").value = "";
    state.editing = null;
    $("gzCouponSubmit").textContent = "Create & Assign Coupon";
    $("gzCouponCancel").hidden = true;
  }

  function resetStatsForm() {
    $("gzGameName").value = "";
    $("gzRounds").value = "0";
    $("gzTotalBet").value = "0";
    $("gzTotalWin").value = "0";
    $("gzStatsNote").value = "";
    state.editing = null;
    $("gzStatsSubmit").textContent = "Add Statistics Record";
    $("gzStatsCancel").hidden = true;
  }

  function editNotification(record) {
    state.editing = { type: "notification", id: record.id };

    $("gzNoticeTitle").value = record.title || "";
    $("gzNoticeMessage").value = record.message || "";
    $("gzNoticeSubmit").textContent = "Update Notification";
    $("gzNoticeCancel").hidden = false;

    showTab("notifications");
    $("gzNotificationForm").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function editCoupon(record, uid) {
    state.editing = { type: "coupon", id: record.id, uid };

    $("gzCouponUid").value = uid;
    $("gzCouponCode").value = record.code || "";
    $("gzCouponAmount").value = record.amount == null ? "" : record.amount;
    $("gzCouponMinimum").value = record.minimumTopup == null ? "0" : record.minimumTopup;
    $("gzCouponExpiry").value = record.expiresAt || "";
    $("gzCouponSubmit").textContent = "Update Coupon";
    $("gzCouponCancel").hidden = false;

    showTab("coupons");
    $("gzCouponForm").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function editStatistics(record, uid) {
    state.editing = { type: "statistics", id: record.id, uid };

    $("gzStatsUid").value = uid;
    $("gzGameName").value = record.gameName || "";
    $("gzRounds").value = record.rounds == null ? "0" : record.rounds;
    $("gzTotalBet").value = record.totalBet == null ? "0" : record.totalBet;
    $("gzTotalWin").value = record.totalWin == null ? "0" : record.totalWin;
    $("gzStatsNote").value = record.note || "";
    $("gzStatsSubmit").textContent = "Update Statistics";
    $("gzStatsCancel").hidden = false;

    showTab("statistics");
    $("gzStatsForm").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function loadCouponRecords() {
    const uid = text($("gzCouponUid").value).trim();
    await verifyTargetUser(uid);
    await loadUserCollection(uid, "coupons", "gzCouponList");
  }

  async function loadStatistics() {
    const uid = text($("gzStatsUid").value).trim();
    await verifyTargetUser(uid);
    await loadUserCollection(uid, "gameStatistics", "gzStatsList");
  }

  async function sendNotification(event) {
    event.preventDefault();

    const title = $("gzNoticeTitle").value.trim();
    const message = $("gzNoticeMessage").value.trim();

    if (!title || !message) {
      throw new Error("Title এবং Message পূরণ করুন।");
    }

    if (state.editing && state.editing.type === "notification") {
      await state.db.collection("notifications")
        .doc(state.editing.id)
        .update({
          title,
          message,
          updatedBy: state.admin.uid,
          updatedAt: SERVER_TIME()
        });

      resetNotificationForm();
      await loadNotifications();
      toast("Notification Update হয়েছে।");
      return;
    }

    await state.db.collection("notifications").add({
      title,
      message,
      active: true,
      createdBy: state.admin.uid,
      createdAt: SERVER_TIME()
    });

    resetNotificationForm();
    await loadNotifications();
    toast("Notification সব ব্যবহারকারীর জন্য প্রকাশ হয়েছে।");
  }

  async function addGiftBonus(event) {
    event.preventDefault();
    requireAdmin();

    const offerId = $("gzOfferId").value.trim();
    const title = $("gzGiftTitle").value.trim();
    const description = $("gzGiftDescription").value.trim();
    const buttonText = $("gzGiftButtonText").value.trim();

    if (!title || !description || !buttonText) {
      throw new Error("সব Offer তথ্য পূরণ করুন।");
    }

    const offerData = {
      title,
      description,
      buttonText,
      active: true,
      updatedBy: state.admin.uid,
      updatedAt: SERVER_TIME()
    };

    if (offerId) {
      await state.db.collection("globalOffers").doc(offerId).update(offerData);
      toast("Offer Update হয়েছে।");
    } else {
      offerData.createdBy = state.admin.uid;
      offerData.createdAt = SERVER_TIME();

      await state.db.collection("globalOffers").add(offerData);
      toast("Global Offer Publish হয়েছে।");
    }

    resetOfferForm();
    await loadGiftRecords();
  }

  async function createCoupon(event) {
    event.preventDefault();

    const uid = text($("gzCouponUid").value).trim();
    await verifyTargetUser(uid);

    const code = $("gzCouponCode").value.trim().toUpperCase();
    const amount = Number($("gzCouponAmount").value);
    const minimumTopup = Number($("gzCouponMinimum").value || 0);
    const expiry = $("gzCouponExpiry").value;

    if (!code || !Number.isFinite(amount) || amount <= 0) {
      throw new Error("সঠিক Coupon Code ও Amount দিন।");
    }

    if (!Number.isFinite(minimumTopup) || minimumTopup < 0) {
      throw new Error("Minimum Top-Up সঠিক নয়।");
    }

    const collection = state.db.collection("Users").doc(uid).collection("coupons");

    if (state.editing && state.editing.type === "coupon") {
      const editingId = state.editing.id;

      const existing = await collection
        .where("code", "==", code)
        .limit(5)
        .get();

      const duplicate = existing.docs.some((doc) => doc.id !== editingId);
      if (duplicate) {
        throw new Error("এই UID-তে Coupon Code আগে থেকেই আছে।");
      }

      await collection.doc(editingId).update({
        code,
        amount,
        minimumTopup,
        expiresAt: expiry || null,
        updatedBy: state.admin.uid,
        updatedAt: SERVER_TIME()
      });

      resetCouponForm();
      await loadUserCollection(uid, "coupons", "gzCouponList");
      toast("Coupon Update হয়েছে।");
      return;
    }

    const existing = await collection.where("code", "==", code).limit(1).get();

    if (!existing.empty) {
      throw new Error("এই UID-তে Coupon Code আগে থেকেই আছে।");
    }

    await collection.add({
      code,
      amount,
      minimumTopup,
      expiresAt: expiry || null,
      status: "active",
      createdBy: state.admin.uid,
      createdAt: SERVER_TIME()
    });

    $("gzCouponCode").value = "";
    $("gzCouponAmount").value = "";
    $("gzCouponMinimum").value = "0";
    $("gzCouponExpiry").value = "";

    await loadCouponRecords();
    toast("Coupon নির্দিষ্ট UID-তে তৈরি হয়েছে।");
  }

  async function addStatistics(event) {
    event.preventDefault();

    const uid = text($("gzStatsUid").value).trim();
    await verifyTargetUser(uid);

    const gameName = $("gzGameName").value.trim();
    const rounds = Number($("gzRounds").value);
    const totalBet = Number($("gzTotalBet").value);
    const totalWin = Number($("gzTotalWin").value);
    const note = $("gzStatsNote").value.trim();

    if (
      !gameName ||
      !Number.isInteger(rounds) || rounds < 0 ||
      !Number.isFinite(totalBet) || totalBet < 0 ||
      !Number.isFinite(totalWin) || totalWin < 0
    ) {
      throw new Error("Statistics-এর তথ্য সঠিকভাবে দিন।");
    }

    const collection = state.db.collection("Users")
      .doc(uid)
      .collection("gameStatistics");

    const data = {
      gameName,
      rounds,
      totalBet,
      totalWin,
      netResult: totalWin - totalBet,
      note
    };

    if (state.editing && state.editing.type === "statistics") {
      await collection.doc(state.editing.id).update({
        ...data,
        updatedBy: state.admin.uid,
        updatedAt: SERVER_TIME()
      });

      resetStatsForm();
      await loadUserCollection(uid, "gameStatistics", "gzStatsList");
      toast("Statistics Record Update হয়েছে।");
      return;
    }

    await collection.add({
      ...data,
      createdBy: state.admin.uid,
      createdAt: SERVER_TIME()
    });

    $("gzGameName").value = "";
    $("gzRounds").value = "0";
    $("gzTotalBet").value = "0";
    $("gzTotalWin").value = "0";
    $("gzStatsNote").value = "";

    await loadStatistics();
    toast("Game Statistics রেকর্ড তৈরি হয়েছে।");
  }

  function bindEvents() {
    document.querySelectorAll("#gzAdminFeatures .gz-card")
      .forEach((button) => {
        button.addEventListener("click", () => showTab(button.dataset.tab));
      });

    $("gzNotificationForm").addEventListener("submit", (event) =>
      runTask(() => sendNotification(event))
    );

    $("gzGiftForm").addEventListener("submit", (event) =>
      runTask(() => addGiftBonus(event))
    );

    $("gzOfferCancel").addEventListener("click", () => {
      if (state.busy) return;
      resetOfferForm();
    });

    $("gzNoticeCancel").addEventListener("click", () => {
      if (state.busy) return;
      resetNotificationForm();
    });

    $("gzCouponForm").addEventListener("submit", (event) =>
      runTask(() => createCoupon(event))
    );

    $("gzCouponCancel").addEventListener("click", () => {
      if (state.busy) return;
      resetCouponForm();
    });

    $("gzStatsForm").addEventListener("submit", (event) =>
      runTask(() => addStatistics(event))
    );

    $("gzStatsCancel").addEventListener("click", () => {
      if (state.busy) return;
      resetStatsForm();
    });

    $("gzLoadStats").addEventListener("click", () =>
      runTask(loadStatistics)
    );

    $("gzCouponUid").addEventListener("change", () =>
      runTask(loadCouponRecords)
    );
  }

  async function handleAuth(user, version) {
    state.admin = null;

    const status = $("gzFeatureStatus");

    if (!user) {
      if (status) {
        status.textContent = "Admin login করুন, তারপর এই ফিচারগুলো ব্যবহার করুন।";
      }
      return;
    }

    try {
      const adminDoc = await state.db.collection("admins").doc(user.uid).get();

      if (version !== state.authVersion) return;

      if (!adminDoc.exists || adminDoc.data().role !== "admin") {
        if (status) status.textContent = "Admin permission পাওয়া যায়নি।";
        return;
      }

      state.admin = user;

      if (status) {
        status.textContent = "Admin Verified · All four features are ready.";
      }

      await loadNotifications();
      await loadGiftRecords();

      console.log("GameZora Admin Studio ready.");
    } catch (error) {
      console.error("Admin verification:", error);
      if (status) {
        status.textContent = error.message || "Admin verification failed.";
      }
    }
  }

  function init() {
    if (!window.firebase || !firebase.auth ||
        typeof firebase.firestore !== "function") {
      console.error("Firebase Auth / Firestore SDK missing.");
      return;
    }

    state.auth = firebase.auth();
    state.db = firebase.firestore();

    addStyles();
    createInterface();

    state.auth.onAuthStateChanged((user) => {
      const version = ++state.authVersion;
      handleAuth(user, version);
    });
  }

  function waitForFirebase() {
    let attempts = 0;

    const timer = setInterval(() => {
      attempts++;

      if (window.firebase && firebase.auth &&
          typeof firebase.firestore === "function") {
        clearInterval(timer);
        init();
      }

      if (attempts >= 40) {
        clearInterval(timer);
        console.error("Firebase SDK not found.");
      }
    }, 250);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", waitForFirebase);
  } else {
    waitForFirebase();
  }

})();
