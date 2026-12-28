
(function () {
  "use strict";

  const state = {
    historyType: "all",
    transactions: [],
    bkashNumber: "01354055665"
  };

  const titles = {
    all: "Recent Transaction History",
    deposit: "Recent Deposit History",
    withdraw: "Recent Withdraw History",
    game: "Recent Game History"
  };

  function formatBdt(paisa) {
    const value = Number(paisa || 0) / 100;
    return `৳${value.toFixed(2)}`;
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, function (char) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[char];
    });
  }

  function inferType(tx) {
    const type = String(tx?.type || tx?.kind || "").toLowerCase();

    if (type.includes("withdraw")) return "withdraw";
    if (type.includes("deposit")) return "deposit";

    if (
      type.includes("game") ||
      type.includes("bet") ||
      type.includes("win")
    ) {
      return "game";
    }

    return "all";
  }

  function inferStatus(tx) {
    const status = String(tx?.status || "").toLowerCase();

    if (
      status === "approved" ||
      status === "completed" ||
      status === "success"
    ) {
      return "approved";
    }

    if (
      status === "rejected" ||
      status === "failed" ||
      status === "cancelled"
    ) {
      return "rejected";
    }

    return "pending";
  }

  function updateWalletUI(data = {}) {
    const wallet = data.wallet || data;

    const mainEl = document.getElementById("mainBalance");
    const bonusEl = document.getElementById("bonusBalance");
    const pendingEl = document.getElementById("pendingBalance");
    const adminBkashEl = document.getElementById("adminBkash");
    const notifBadgeEl = document.getElementById("notifBadge");

    if (mainEl) {
      mainEl.textContent = formatBdt(
        wallet.available_balance_paisa ??
        wallet.balance_paisa ??
        0
      );
    }

    if (bonusEl) {
      bonusEl.textContent = formatBdt(
        wallet.bonus_balance_paisa ?? 0
      );
    }

    if (pendingEl) {
      pendingEl.textContent = formatBdt(
        wallet.pending_balance_paisa ?? 0
      );
    }

    const bkash = data.bkashNumber || data.bkash_number;

    if (bkash) {
      state.bkashNumber = String(bkash).trim();

      if (adminBkashEl) {
        adminBkashEl.textContent = state.bkashNumber;
      }
    }

    if (
      notifBadgeEl &&
      typeof data.unread_notifications === "number"
    ) {
      notifBadgeEl.textContent = String(
        data.unread_notifications
      );

      notifBadgeEl.style.display =
        data.unread_notifications > 0
          ? "inline-flex"
          : "none";
    }
  }

  function renderHistory() {
    const listEl = document.getElementById("depositHistoryList");
    const countEl = document.getElementById("depositHistoryCount");
    const titleEl = document.getElementById("historySectionTitle");

    if (!listEl || !countEl) return;

    if (titleEl) {
      titleEl.textContent =
        titles[state.historyType] || titles.all;
    }

    const filtered = state.transactions.filter(function (tx) {
      if (state.historyType === "all") return true;
      return inferType(tx) === state.historyType;
    });

    countEl.textContent = String(filtered.length);

    if (!filtered.length) {
      listEl.innerHTML =
        '<div class="empty">No history records yet.</div>';
      return;
    }

    listEl.innerHTML = filtered.map(function (tx) {
      const type = inferType(tx);
      const status = inferStatus(tx);

      const ref = escapeHTML(
        tx.reference_id || tx.trx_id || tx.id || ""
      );

      const sign = type === "withdraw" ? "-" : "+";

      const amount = formatBdt(
        Math.abs(Number(tx.amount_paisa || 0))
      );

      let time = "";

      if (tx.created_at) {
        const date = new Date(tx.created_at);

        if (!Number.isNaN(date.getTime())) {
          time = escapeHTML(date.toLocaleString());
        }
      }

      return `
        <div class="gz-history-item" data-type="${type}">
          <div>
            <strong>${type.toUpperCase()}</strong>
            <div style="opacity:0.8;font-size:11px;margin-top:2px;">
              ${ref ? `Ref: ${ref}` : ""}
              ${time ? ` • ${time}` : ""}
            </div>
          </div>

          <div style="text-align:right;">
            <div style="font-weight:800;font-size:13px;">
              ${sign}${amount}
            </div>
            <span class="gz-status ${status}">${status}</span>
          </div>
        </div>
      `;
    }).join("");
  }

  function openModal(mode) {
    const modal = document.getElementById("walletModal");
    const title = document.getElementById("walletModalTitle");
    const depForm = document.getElementById("depositForm");
    const wdForm = document.getElementById("withdrawForm");
    const msg = document.getElementById("walletModalMsg");

    if (!modal) return;

    if (msg) msg.textContent = "";

    const isWithdraw = mode === "withdraw";

    if (title) {
      title.textContent = isWithdraw ? "WITHDRAW" : "DEPOSIT";
    }

    if (depForm) {
      depForm.style.display = isWithdraw ? "none" : "block";
    }

    if (wdForm) {
      wdForm.style.display = isWithdraw ? "block" : "none";
    }

    modal.style.display = "flex";
  }

  async function copyText(text) {
    // প্রথমে Clipboard API চেষ্টা
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {
        // ব্যর্থ হলে নিচের fallback ব্যবহার হবে
      }
    }

    // বিকল্প Copy পদ্ধতি
    const temp = document.createElement("textarea");

    temp.value = text;
    temp.setAttribute("readonly", "");
    temp.style.position = "fixed";
    temp.style.left = "-9999px";
    temp.style.top = "0";
    temp.style.opacity = "0";

    document.body.appendChild(temp);
    temp.select();
    temp.setSelectionRange(0, temp.value.length);

    let copied = false;

    try {
      copied = document.execCommand("copy");
    } catch (_) {
      copied = false;
    }

    temp.remove();

    if (!copied) {
      throw new Error("Copy failed");
    }

    return true;
  }

  // শুধু Copy label পরিবর্তন হবে; IMG বা button HTML নয়
  function showCopySuccess(btn) {
    if (!btn) return;

    const label = btn.querySelector(".copy-label");

    if (!label) return;

    if (!btn.dataset.originalLabel) {
      btn.dataset.originalLabel = label.textContent;
    }

    label.textContent = "Copied!";

    if (btn.copyResetTimer) {
      clearTimeout(btn.copyResetTimer);
    }

    btn.copyResetTimer = setTimeout(function () {
      label.textContent = btn.dataset.originalLabel;
    }, 1800);
  }

  function showModalMessage(message) {
    const msg = document.getElementById("walletModalMsg");

    if (msg) {
      msg.textContent = message;
    }
  }

  document.addEventListener("click", async function (e) {
    const target = e.target;

    if (!target || typeof target.closest !== "function") return;

    // DEPOSIT
    const depositBtn = target.closest("#depositBtn");

    if (depositBtn) {
      openModal("deposit");
      return;
    }

    // WITHDRAW
    const withdrawBtn = target.closest("#withdrawBtn");

    if (withdrawBtn) {
      openModal("withdraw");
      return;
    }

    // QUICK BKASH COPY
    const quickCopyBtn = target.closest("#quickCopyBtn");

    if (quickCopyBtn) {
      try {
        await copyText(state.bkashNumber);
        showCopySuccess(quickCopyBtn);
      } catch (_) {
        showModalMessage("Copy failed. Please try again.");
      }

      return;
    }

    // MODAL BKASH COPY
    const copyBkashBtn = target.closest("#copyBkashBtn");

    if (copyBkashBtn) {
      try {
        await copyText(state.bkashNumber);
        showModalMessage("bKash number copied!");
      } catch (_) {
        showModalMessage("Copy failed. Please try again.");
      }

      return;
    }

    // HISTORY FILTER
    const histCard = target.closest(".gz-hist-card");

    if (histCard) {
      document.querySelectorAll(".gz-hist-card").forEach(
        function (card) {
          card.classList.remove("is-active");
        }
      );

      histCard.classList.add("is-active");

      state.historyType =
        histCard.dataset.historyType || "all";

      renderHistory();
      return;
    }

    // MENU / SERVICE MESSAGES
    const menuOrSrv = target.closest(
      "#notifRow, #giftsRow, #couponsRow, #statsRow, " +
      "#srvSettings, #srvFeedback, #srvAnnounce, " +
      "#srvSupport, #srvGuide, #srvAbout"
    );

    if (menuOrSrv) {
      const modal = document.getElementById("walletModal");

      if (modal && modal.style.display === "flex") {
        const label = menuOrSrv.textContent
          .trim()
          .split("\n")[0];

        showModalMessage(`${label} — Coming soon.`);
      }
    }
  });

  // Wallet data update
  document.addEventListener("gz:wallet-loaded", function (e) {
    updateWalletUI(e.detail || {});
  });

  // Transaction history update
  document.addEventListener(
    "gz:transactions-loaded",
    function (e) {
      state.transactions = Array.isArray(
        e.detail?.transactions
      )
        ? e.detail.transactions
        : [];

      renderHistory();
    }
  );

  // Compatibility with external history-filter events
  document.addEventListener("gz:history-filter", function (e) {
    state.historyType = e.detail?.type || "all";
    renderHistory();
  });

  // Initial history render
  renderHistory();

})();
