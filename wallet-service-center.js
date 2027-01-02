
(function () {
  "use strict";

  if (window.gzServiceCenterLoaded) return;
  window.gzServiceCenterLoaded = true;

  const state = {
    auth: null,
    db: null,
    user: null,
    busy: false
  };

  const $ = id => document.getElementById(id);

  function getDB() {
    return window.db || firebase.firestore();
  }

  function getAuth() {
    return window.auth || firebase.auth();
  }

  function el(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }

  function time(value) {
    if (!value) return "";
    const date = value.toDate ? value.toDate() : new Date(value);
    return isNaN(date.getTime()) ? "" : date.toLocaleString();
  }

  function styles() {
    if ($("gzServiceStyles")) return;

    const style = el("style");
    style.id = "gzServiceStyles";
    style.textContent = `
      #gzServiceModal {
        position:fixed;
        inset:0;
        z-index:1000000;
        display:none;
        align-items:center;
        justify-content:center;
        padding:12px;
        background:rgba(0,0,0,.80);
      }

      #gzServiceModal.open {
        display:flex;
      }

      .gz-service-box {
        width:100%;
        max-width:520px;
        max-height:88vh;
        display:flex;
        flex-direction:column;
        overflow:hidden;
        color:#f4fff9;
        background:linear-gradient(145deg,#102c25,#071b20,#102b3d);
        border:1px solid #d6b86d;
        box-shadow:0 12px 40px #0009;
      }

      .gz-service-head {
        display:flex;
        justify-content:space-between;
        align-items:center;
        padding:14px;
        border-bottom:1px solid #b99a554d;
      }

      .gz-service-head h3 {
        margin:0;
        color:#f5d991;
        font-size:17px;
      }

      .gz-service-close {
        width:35px;
        height:35px;
        color:white;
        background:linear-gradient(120deg,#176b55,#183b62);
        border:1px solid #d6b86d;
        font-size:22px;
      }

      .gz-service-body {
        overflow-y:auto;
        padding:14px;
      }

      .gz-service-body label {
        display:block;
        margin:12px 0 5px;
        color:#f0d99e;
        font-size:12px;
        font-weight:700;
      }

      .gz-service-body input,
      .gz-service-body textarea,
      .gz-service-body select {
        display:block;
        width:100%;
        box-sizing:border-box;
        padding:11px;
        color:white;
        background:#071711;
        border:1px solid #648b75;
        border-radius:4px;
        font-size:13px;
        outline:none;
      }

      .gz-service-body textarea {
        min-height:95px;
        resize:vertical;
      }

      .gz-service-submit {
        width:100%;
        padding:12px;
        margin-top:13px;
        color:white;
        font-weight:800;
        background:linear-gradient(110deg,#15966b,#1768ad,#bd8c35);
        border:1px solid #f0d99e;
        border-radius:4px;
      }

      .gz-service-submit:disabled {
        opacity:.5;
      }

      .gz-service-record {
        padding:12px;
        margin-bottom:10px;
        background:linear-gradient(135deg,#123c30,#102c43,#26334a);
        border:1px solid #b99a5577;
        border-left:3px solid #e5c77e;
        overflow-wrap:anywhere;
      }

      .gz-service-record strong {
        display:block;
        color:#f5d991;
        font-size:13px;
      }

      .gz-service-record p {
        margin:8px 0;
        color:#e3eee8;
        font-size:12px;
        line-height:1.6;
        white-space:pre-wrap;
      }

      .gz-service-meta {
        color:#b6c9c0;
        font-size:10px;
      }

      .gz-service-status {
        display:inline-block;
        margin-top:7px;
        padding:4px 8px;
        color:#ffe5a0;
        background:#6b512a;
        font-size:10px;
      }

      .gz-service-empty {
        padding:20px 8px;
        color:#c2d4cc;
        text-align:center;
        font-size:13px;
      }

      .gz-service-info {
        padding:13px;
        margin-bottom:10px;
        background:linear-gradient(130deg,#164a39,#155078,#79552a);
        border:1px solid #e2c77e;
        color:white;
        font-size:12px;
        line-height:1.7;
      }
    `;

    document.head.appendChild(style);
  }

  function createModal() {
    if ($("gzServiceModal")) return;

    const modal = el("div");
    modal.id = "gzServiceModal";

    const box = el("div", "gz-service-box");
    const head = el("div", "gz-service-head");

    const title = el("h3", "", "GameZora Service Center");
    title.id = "gzServiceTitle";

    const close = el("button", "gz-service-close", "×");
    close.type = "button";
    close.addEventListener("click", closeModal);

    const body = el("div", "gz-service-body");
    body.id = "gzServiceBody";

    head.append(title, close);
    box.append(head, body);
    modal.appendChild(box);
    document.body.appendChild(modal);

    modal.addEventListener("click", event => {
      if (event.target === modal) closeModal();
    });
  }

  function closeModal() {
    $("gzServiceModal")?.classList.remove("open");
  }

  function openModal(title) {
    $("gzServiceTitle").textContent = title;
    $("gzServiceBody").replaceChildren();
    $("gzServiceModal").classList.add("open");
  }

  function message(value) {
    $("gzServiceBody").replaceChildren(
      el("div", "gz-service-empty", value)
    );
  }

  function button(label, callback) {
    const btn = el("button", "gz-service-submit", label);
    btn.type = "button";
    btn.addEventListener("click", callback);
    return btn;
  }

  function addInfo(title, description) {
    const card = el("div", "gz-service-info");
    card.append(
      el("strong", "", title),
      el("p", "", description)
    );
    $("gzServiceBody").appendChild(card);
  }

  function requireUser() {
    if (!state.user) {
      throw new Error("অনুগ্রহ করে Login করুন।");
    }
  }

  function renderTicket(ticket) {
    const card = el("article", "gz-service-record");

    card.appendChild(
      el("strong", "", ticket.subject || "Support Request")
    );

    card.appendChild(
      el("p", "", "আপনার সমস্যা:\n" + (ticket.message || ""))
    );

    if (ticket.adminReply) {
      card.appendChild(
        el("p", "", "Admin Reply:\n" + ticket.adminReply)
      );
    } else {
      card.appendChild(
        el("p", "", "Admin-এর উত্তর এখনো আসেনি।")
      );
    }

    card.appendChild(
      el("span", "gz-service-status", ticket.status || "pending")
    );

    if (ticket.createdAt) {
      card.appendChild(
        el("div", "gz-service-meta", time(ticket.createdAt))
      );
    }

    $("gzServiceBody").appendChild(card);
  }

  async function loadTickets() {
    requireUser();
    message("Loading support requests...");

    const snapshot = await state.db
      .collection("supportTickets")
      .where("uid", "==", state.user.uid)
      .get();

    const records = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));

    records.sort((a, b) => {
      const ta = a.createdAt?.toMillis?.() || 0;
      const tb = b.createdAt?.toMillis?.() || 0;
      return tb - ta;
    });

    $("gzServiceBody").replaceChildren();

    if (!records.length) {
      message("এখনো কোনো Support Request নেই।");
      return;
    }

    records.forEach(renderTicket);
  }

  function supportForm() {
    const body = $("gzServiceBody");

    addInfo(
      "Customer Support",
      "আপনার সমস্যা বিস্তারিত লিখে Support Request পাঠান। Admin উত্তর দিলে এখানেই দেখতে পারবেন।"
    );

    const subjectLabel = el("label", "", "Subject / Problem Type");
    const subject = el("select");
    [
      ["", "Select a subject"],
      ["Deposit Problem", "Deposit Problem"],
      ["Withdraw Problem", "Withdraw Problem"],
      ["Account Problem", "Account Problem"],
      ["Wallet Problem", "Wallet Problem"],
      ["Other", "Other"]
    ].forEach(([value, label]) => {
      const option = el("option", "", label);
      option.value = value;
      subject.appendChild(option);
    });

    const messageLabel = el("label", "", "Describe Your Problem");
    const details = el("textarea");
    details.maxLength = 3000;
    details.placeholder = "আপনার সমস্যাটি বিস্তারিত লিখুন...";

    const send = button("Submit Support Request", async () => {
      if (state.busy) return;

      try {
        requireUser();

        if (!subject.value) {
          throw new Error("একটি Subject নির্বাচন করুন।");
        }

        if (details.value.trim().length < 5) {
          throw new Error("সমস্যাটি বিস্তারিত লিখুন।");
        }

        state.busy = true;
        send.disabled = true;
        send.textContent = "Submitting...";

        await state.db.collection("supportTickets").add({
          uid: state.user.uid,
          subject: subject.value,
          message: details.value.trim(),
          status: "pending",
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        alert("আপনার Support Request জমা হয়েছে।");
        await loadTickets();

      } catch (error) {
        alert(error.message || "Request পাঠানো যায়নি।");
      } finally {
        state.busy = false;
        send.disabled = false;
        send.textContent = "Submit Support Request";
      }
    });

    body.append(subjectLabel, subject, messageLabel, details, send);

    body.appendChild(
      button("My Support Requests", loadTickets)
    );
  }

  function feedbackForm() {
    const body = $("gzServiceBody");

    addInfo(
      "Feedback",
      "GameZora সম্পর্কে আপনার মতামত বা পরামর্শ আমাদের জানান।"
    );

    const categoryLabel = el("label", "", "Feedback Category");
    const category = el("select");

    [
      ["Suggestion", "Suggestion"],
      ["Bug Report", "Bug Report"],
      ["User Experience", "User Experience"],
      ["Other", "Other"]
    ].forEach(([value, label]) => {
      const option = el("option", "", label);
      option.value = value;
      category.appendChild(option);
    });

    const messageLabel = el("label", "", "Your Feedback");
    const details = el("textarea");
    details.maxLength = 3000;
    details.placeholder = "আপনার মতামত লিখুন...";

    const send = button("Submit Feedback", async () => {
      try {
        requireUser();

        if (details.value.trim().length < 5) {
          throw new Error("আপনার Feedback লিখুন।");
        }

        send.disabled = true;
        send.textContent = "Submitting...";

        await state.db.collection("feedback").add({
          uid: state.user.uid,
          category: category.value,
          message: details.value.trim(),
          status: "pending",
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        alert("আপনার Feedback জমা হয়েছে।");
        details.value = "";

      } catch (error) {
        alert(error.message || "Feedback পাঠানো যায়নি।");
      } finally {
        send.disabled = false;
        send.textContent = "Submit Feedback";
      }
    });

    body.append(categoryLabel, category, messageLabel, details, send);
  }

  async function loadAnnouncements() {
    requireUser();
    message("Loading announcements...");

    const snapshot = await state.db
      .collection("notifications")
      .get();

    const records = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));

    records.sort((a, b) =>
      (b.createdAt?.toMillis?.() || 0) -
      (a.createdAt?.toMillis?.() || 0)
    );

    $("gzServiceBody").replaceChildren();

    if (!records.length) {
      message("এখনো কোনো Announcement নেই।");
      return;
    }

    records.forEach(item => {
      const card = el("article", "gz-service-record");
      card.append(
        el("strong", "", item.title || "Announcement"),
        el("p", "", item.message || ""),
        el("div", "gz-service-meta", time(item.createdAt))
      );
      $("gzServiceBody").appendChild(card);
    });
  }

  function showSettings() {
    requireUser();
    openModal("Settings");

    addInfo(
      "Account Information",
      "আপনার GameZora Account-এর তথ্য"
    );

    const user = state.user;

    const card = el("article", "gz-service-record");
    card.append(
      el("strong", "", "Account Details"),
      el("p", "", "UID: " + user.uid),
      el("p", "", "Email: " + (user.email || "Not available")),
      el("p", "", "Phone: " + (user.phoneNumber || "Not available")),
      el("p", "", "Email Verified: " + (user.emailVerified ? "Yes" : "No"))
    );

    $("gzServiceBody").appendChild(card);
  }

  function showGuide() {
    openModal("Beginner's Guide");

    const steps = [
      ["1. Create Account", "আপনার GameZora Account তৈরি করে Login করুন।"],
      ["2. Wallet", "Wallet থেকে আপনার Balance, Deposit ও Withdraw Request পরিচালনা করুন।"],
      ["3. Transactions", "Transaction History থেকে আগের লেনদেন দেখুন।"],
      ["4. Promotions", "Promotion Section থেকে চলমান Offer ও Bonus দেখুন।"],
      ["5. Customer Support", "কোনো সমস্যা হলে Support Request পাঠান। Admin-এর উত্তর Wallet-এ দেখতে পারবেন।"]
    ];

    steps.forEach(([title, description]) => {
      addInfo(title, description);
    });
  }

  function showAbout() {
    openModal("About GameZora");

    addInfo(
      "GameZora",
      "Play · Explore · Enjoy\n\nGameZora একটি অনলাইন Gaming Platform। ব্যবহারকারীদের জন্য Wallet, Transaction History, Promotions এবং Customer Support সুবিধা রয়েছে।\n\nযেকোনো সহায়তার জন্য Wallet-এর Customer Service ব্যবহার করুন।"
    );
  }

  function bindButtons() {
    const actions = {
      srvSettings: showSettings,
      srvFeedback: () => {
        requireUser();
        openModal("Feedback");
        feedbackForm();
      },
      srvAnnounce: () => {
        openModal("Announcement");
        loadAnnouncements().catch(error => message(error.message));
      },
      srvSupport: () => {
        requireUser();
        openModal("Customer Service");
        supportForm();
      },
      srvGuide: showGuide,
      srvAbout: showAbout
    };

    Object.entries(actions).forEach(([id, callback]) => {
      const btn = $(id);
      if (!btn || btn.dataset.gzServiceBound === "1") return;

      btn.dataset.gzServiceBound = "1";

      btn.addEventListener("click", () => {
        try {
          requireUser();
          if (id === "srvSupport") callback();
          else if (id === "srvFeedback") callback();
          else if (id === "srvAnnounce") callback();
          else callback();
        } catch (error) {
          alert(error.message || "Please login first.");
        }
      });
    });
  }

  function init() {
    try {
      state.db = getDB();
      state.auth = getAuth();

      styles();
      createModal();
      bindButtons();

      state.auth.onAuthStateChanged(user => {
        state.user = user || null;
        if (!user) closeModal();
      });

    } catch (error) {
      console.error("GameZora Service Center:", error);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
