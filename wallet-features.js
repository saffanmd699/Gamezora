
(function () {
  "use strict";

  if (window.gameZoraWalletFeaturesLoaded) return;
  window.gameZoraWalletFeaturesLoaded = true;

  const state = {
    user: null,
    loading: false,
    currentType: "",
    notifications: [],
    readIds: new Set()
  };

  const TYPES = {
    notifRow: {
      title: "Notifications",
      collection: "notifications",
      type: "notifications"
    },
    giftsRow: {
      title: "Gifts & Bonus",
      type: "gifts"
    },
    couponsRow: {
      title: "My Top-Up Coupons",
      type: "coupons"
    },
    statsRow: {
      title: "Game Statistics",
      type: "gameStatistics"
    }
  };

  const $ = (id) => document.getElementById(id);

  function getDB() {
    if (window.db) return window.db;

    if (window.firebase && firebase.firestore) {
      return firebase.firestore();
    }

    throw new Error("Firebase Firestore is not available.");
  }

  function getAuth() {
    if (window.auth) return window.auth;

    if (window.firebase && firebase.auth) {
      return firebase.auth();
    }

    throw new Error("Firebase Authentication is not available.");
  }

  function make(tag, className, text) {
    const el = document.createElement(tag);

    if (className) el.className = className;
    if (text !== undefined) el.textContent = String(text);

    return el;
  }

  function formatDate(value) {
    if (!value) return "";

    let date = value;

    if (value && typeof value.toDate === "function") {
      date = value.toDate();
    } else if (typeof value === "number") {
      date = new Date(value);
    } else if (typeof value === "string") {
      date = new Date(value);
    }

    if (!(date instanceof Date) || isNaN(date.getTime())) {
      return "";
    }

    return date.toLocaleString();
  }

  function addStyles() {
    if ($("gzFeatureStyles")) return;

    const style = make("style");
    style.id = "gzFeatureStyles";

    style.textContent = `
      #gzFeatureModal {
        position: fixed;
        inset: 0;
        z-index: 999999;
        display: none;
        align-items: center;
        justify-content: center;
        padding: 14px;
        background: rgba(0,0,0,.78);
      }

      #gzFeatureModal.gz-feature-open {
        display: flex;
      }

      .gz-feature-box {
        width: 100%;
        max-width: 520px;
        max-height: 82vh;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        background: #101c19;
        border: 1px solid #b99a55;
        color: #f5f5f5;
        box-shadow: 0 12px 45px rgba(0,0,0,.5);
      }

      .gz-feature-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 16px;
        border-bottom: 1px solid rgba(201,169,96,.3);
      }

      .gz-feature-title {
        margin: 0;
        font-size: 19px;
        font-weight: 700;
      }

      .gz-feature-close {
        width: 36px;
        height: 36px;
        border: 1px solid #9b8048;
        background: #172720;
        color: white;
        font-size: 22px;
        cursor: pointer;
      }

      .gz-feature-content {
        padding: 15px;
        overflow-y: auto;
      }

      .gz-feature-message {
        padding: 18px 10px;
        text-align: center;
        color: #c7d0ca;
        font-size: 14px;
      }

      .gz-feature-card {
        padding: 14px;
        margin-bottom: 11px;
        background: #172720;
        border: 1px solid rgba(201,169,96,.28);
      }

      .gz-feature-card-title {
        margin: 0 0 8px;
        font-size: 15px;
        font-weight: 700;
        color: #f1d18b;
        overflow-wrap: anywhere;
      }

      .gz-feature-card-text {
        margin: 5px 0;
        color: #e0e7e2;
        font-size: 13px;
        line-height: 1.55;
        overflow-wrap: anywhere;
        white-space: pre-wrap;
      }

      .gz-feature-date {
        margin-top: 9px;
        color: #9eaaa2;
        font-size: 11px;
      }

      .gz-feature-status {
        display: inline-block;
        margin-top: 8px;
        padding: 4px 9px;
        background: #263b30;
        color: #e5c77e;
        font-size: 11px;
      }

      .gz-feature-action {
        display: block;
        width: 100%;
        margin-top: 10px;
        padding: 9px;
        border: 1px solid #b99a55;
        background: #263b30;
        color: #f5d994;
        font-weight: 600;
        cursor: pointer;
      }
    `;

    document.head.appendChild(style);
  }

  function createModal() {
    if ($("gzFeatureModal")) return;

    const overlay = make("div");
    overlay.id = "gzFeatureModal";

    const box = make("div", "gz-feature-box");

    const head = make("div", "gz-feature-head");

    const title = make("h3", "gz-feature-title", "GameZora");
    title.id = "gzFeatureTitle";

    const close = make("button", "gz-feature-close", "×");
    close.type = "button";
    close.id = "gzFeatureClose";
    close.setAttribute("aria-label", "Close");

    const content = make("div", "gz-feature-content");
    content.id = "gzFeatureContent";

    head.append(title, close);
    box.append(head, content);
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    close.addEventListener("click", closeModal);

    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) closeModal();
    });
  }

  function closeModal() {
    const modal = $("gzFeatureModal");
    if (modal) modal.classList.remove("gz-feature-open");
  }

  function showMessage(message) {
    const content = $("gzFeatureContent");
    if (!content) return;

    content.replaceChildren(
      make("div", "gz-feature-message", message)
    );
  }

  function addCard(data, options) {
    const content = $("gzFeatureContent");
    const card = make("article", "gz-feature-card");

    const title = data.title || data.name ||
      data.gameName || data.code ||
      options.fallbackTitle || "GameZora";

    card.appendChild(
      make("h4", "gz-feature-card-title", title)
    );

    const excluded = [
      "title", "name", "gameName", "code",
      "createdAt", "updatedAt", "isRead"
    ];

    Object.keys(data).forEach(function (key) {
      if (excluded.includes(key)) return;

      const value = data[key];

      if (
        value === null ||
        value === undefined ||
        typeof value === "object"
      ) return;

      const line = make(
        "p",
        "gz-feature-card-text",
        key + ": " + value
      );

      card.appendChild(line);
    });

    const date = formatDate(data.createdAt);

    if (date) {
      card.appendChild(
        make("div", "gz-feature-date", date)
      );
    }

    if (data.status) {
      card.appendChild(
        make("span", "gz-feature-status", data.status)
      );
    }

    if (options.unread) {
      card.appendChild(
        make("span", "gz-feature-status", "Unread")
      );
    }

    if (options.readButton) {
      const button = make(
        "button",
        "gz-feature-action",
        "Mark as read"
      );

      button.type = "button";

      button.addEventListener("click", function () {
        markNotificationRead(options.id, button);
      });

      card.appendChild(button);
    }

    content.appendChild(card);
  }

  async function markNotificationRead(id, button) {
    try {
      const user = state.user;
      if (!user) throw new Error("Please log in again.");

      await getDB()
        .collection("Users")
        .doc(user.uid)
        .collection("notificationReads")
        .doc(id)
        .set({
          isRead: true,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });

      state.readIds.add(id);

      if (button) {
        button.textContent = "Read";
        button.disabled = true;
      }

      updateNotificationBadge();

    } catch (error) {
      alert(error.message || "Could not update notification.");
    }
  }

  function updateNotificationBadge() {
    const badge = $("notifBadge");
    if (!badge) return;

    const unread = state.notifications.filter(function (item) {
      return !state.readIds.has(item.id);
    }).length;

    badge.textContent = unread > 99 ? "99+" : String(unread);
    badge.style.display = unread ? "" : "none";
  }

  async function loadNotifications() {
    const db = getDB();
    const user = state.user;

    const results = await Promise.all([
      db.collection("notifications").get(),
      db.collection("Users")
        .doc(user.uid)
        .collection("notificationReads")
        .get()
    ]);

    state.readIds = new Set(
      results[1].docs
        .filter(doc => doc.data().isRead === true)
        .map(doc => doc.id)
    );

    state.notifications = results[0].docs.map(function (doc) {
      return {
        id: doc.id,
        ...doc.data()
      };
    });

    state.notifications.sort(function (a, b) {
      const da = formatDate(a.createdAt);
      const db = formatDate(b.createdAt);

      return new Date(db || 0) - new Date(da || 0);
    });

    updateNotificationBadge();

    const content = $("gzFeatureContent");
    content.replaceChildren();

    if (!state.notifications.length) {
      showMessage("No notifications available yet.");
      return;
    }

    state.notifications.forEach(function (item) {
      const unread = !state.readIds.has(item.id);

      addCard(item, {
        unread: unread,
        readButton: unread,
        id: item.id,
        fallbackTitle: "Notification"
      });
    });
  }

  async function loadPrivateCollection(collectionName) {
    const user = state.user;

    const snapshot = await getDB()
      .collection("Users")
      .doc(user.uid)
      .collection(collectionName)
      .get();

    const docs = snapshot.docs.map(function (doc) {
      return {
        id: doc.id,
        ...doc.data()
      };
    });

    docs.sort(function (a, b) {
      return new Date(formatDate(b.createdAt) || 0) -
        new Date(formatDate(a.createdAt) || 0);
    });

    const content = $("gzFeatureContent");
    content.replaceChildren();

    if (!docs.length) {
      const messages = {
        gifts: "You have no gifts or bonuses yet.",
        coupons: "You have no top-up coupons yet.",
        gameStatistics: "No game statistics available yet."
      };

      showMessage(messages[collectionName]);
      return;
    }

    docs.forEach(function (item) {
      addCard(item, {
        fallbackTitle: collectionName
      });
    });
  }

  async function openFeature(type) {
    const config = TYPES[type];
    if (!config) return;

    const user = state.user;

    if (!user) {
      alert("Please log in to view your account information.");
      return;
    }

    state.currentType = config.type;

    $("gzFeatureTitle").textContent = config.title;
    $("gzFeatureModal").classList.add("gz-feature-open");

    showMessage("Loading...");

    try {
      if (state.loading) return;
      state.loading = true;

      if (config.type === "notifications") {
        await loadNotifications();
      } else {
        await loadPrivateCollection(config.type);
      }

    } catch (error) {
      console.error("GameZora wallet feature error:", error);
      showMessage(
        "Could not load data. Please try again. " +
        (error.message || "")
      );
    } finally {
      state.loading = false;
    }
  }

  function bindButtons() {
    Object.keys(TYPES).forEach(function (id) {
      const button = $(id);
      if (!button || button.dataset.gzFeatureBound === "1") {
        return;
      }

      button.dataset.gzFeatureBound = "1";

      button.addEventListener("click", function (event) {
        event.preventDefault();
        openFeature(id);
      });
    });
  }

  function init() {
    addStyles();
    createModal();
    bindButtons();

    getAuth().onAuthStateChanged(function (user) {
      state.user = user || null;

      if (!user) {
        state.notifications = [];
        state.readIds.clear();
        updateNotificationBadge();
        closeModal();
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();
