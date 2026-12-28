
(function () {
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
    const val = Number(paisa || 0) / 100;
    return `৳${val.toFixed(2)}`;
  }

  function inferType(tx) {
    const t = String(tx?.type || tx?.kind || "").toLowerCase();
    if (t.includes("withdraw")) return "withdraw";
    if (t.includes("deposit")) return "deposit";
    if (t.includes("game") || t.includes("bet") || t.includes("win")) return "game";
    return "all";
  }

  function inferStatus(tx) {
    const s = String(tx?.status || "").toLowerCase();
    if (s === "approved" || s === "completed" || s === "success") return "approved";
    if (s === "rejected" || s === "failed" || s === "cancelled") return "rejected";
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
        wallet.available_balance_paisa ?? wallet.balance_paisa ?? 0
      );
    }

    if (bonusEl) {
      bonusEl.textContent = formatBdt(wallet.bonus_balance_paisa ?? 0);
    }

    if (pendingEl) {
      pendingEl.textContent = formatBdt(wallet.pending_balance_paisa ?? 0);
    }

    if (data.bkashNumber || data.bkash_number) {
      state.bkashNumber = String(
        data.bkashNumber || data.bkash_number
      ).trim();

      if (adminBkashEl) {
        adminBkashEl.textContent = state.bkashNumber;
      }
    }

    if (notifBadgeEl && typeof data.unread_notifications === "number") {
      notifBadgeEl.textContent = String(data.unread_notifications);
      notifBadgeEl.style.display =
        data.unread_notifications > 0 ? "inline-flex" : "none";
    }
  }

  function renderHistory() {
    const listEl = document.getElementById("depositHistoryList");
    const countEl = document.getElementById("depositHistoryCount");
    const titleEl = document.getElementById("historySectionTitle");

    if (!listEl || !countEl) return;

    if (titleEl) {
      titleEl.textContent = titles[state.historyType] || titles.all;
    }

    const filtered = state.transactions.filter((tx) => {
      if (state.historyType === "all") return true;
      return inferType(tx) === state.historyType;
    });

    countEl.textContent = String(filtered.length);

    if (!filtered.length) {
      listEl.innerHTML =
        `<div class="empty">No history records yet.</div>`;
      return;
    }

    listEl.innerHTML = filtered.map((tx) => {
      const type = inferType(tx);
      const status = inferStatus(tx);
      const ref = tx.reference_id || tx.trx_id || tx.id || "";
      const sign = type === "withdraw" ? "-" : "+";
      const amount = formatBdt(
        Math.abs(Number(tx.amount_paisa || 0))
      );
      const time = tx.created_at
        ? new Date(tx.created_at).toLocaleString()
        : "";

      return `
        <div class="gz-history-item" data-type="${type}">
          <div>
            <strong>${type.toUpperCase()}</strong>
            <div style="opacity:0.8;font-size:11px;margin-top:2px;">
              ${ref ? `Ref: ${ref}` : ""}${time ? ` • ${time}` : ""}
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
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }

    const temp = document.createElement("textarea");
    temp.value = text;
    temp.style.position = "fixed";
    temp.style.opacity = "0";
    temp.style.pointerEvents = "none";

    document.body.appendChild(temp);
    temp.select();

    const copied = document.execCommand("copy");
    temp.remove();

    if (!copied) {
      throw new Error("Copy failed");
    }
  }

  // শুধু লেখাটি পরিবর্তন হবে, লোগো বা বাটনের HTML নয়
  function showCopySuccess(btn) {
    if (!btn) return;

    const label = btn.querySelector(".copy-label");

    if (!label) return;

    if (!btn.dataset.originalLabel) {
      btn.dataset.originalLabel = label.textContent;
    }

    label.textContent = "Copied!";

    clearTimeout(btn.copyResetTimer);

    btn.copyResetTimer = setTimeout(() => {
      label.textContent = btn.dataset.originalLabel;
    }, 1800);
  }

  document.addEventListener("click", async (e) => {
    const depositBtn = e.target.closest("#depositBtn");
    if (depositBtn) {
      openModal("deposit");
      return;
    }

    const withdrawBtn = e.target.closest("#withdrawBtn");
    if (withdrawBtn) {
      openModal("withdraw");
      return;
    }

    const quickCopyBtn = e.target.closest("#quickCopyBtn");

    if (quickCopyBtn) {
      try {
        await copyText(state.bkashNumber);
        showCopySuccess(quickCopyBtn);
      } catch (_) {
        const msg = document.getElementById("walletModalMsg");
        if (msg) {
          msg.textContent = "Copy failed. Please try again.";
        }
      }
      return;
    }

    const copyBkashBtn = e.target.closest("#copyBkashBtn");

    if (copyBkashBtn) {
      try {
        await copyText(state.bkashNumber);

        const msg = document.getElementById("walletModalMsg");
        if (msg) {
          msg.textContent = "bKash number copied!";
        }
      } catch (_) {
        const msg = document.getElementById("walletModalMsg");
        if (msg) {
          msg.textContent = "Copy failed. Please try again.";
        }
      }
      return;
    }

    const histCard = e.target.closest(".gz-hist-card");

    if (histCard) {
      document.querySelectorAll(".gz-hist-card").forEach((c) => {
        c.classList.remove("is-active");
      });

      histCard.classList.add("is-active");
      state.historyType = histCard.dataset.historyType || "all";
      renderHistory();
      return;
    }

    const menuOrSrv = e.target.closest(
      "#notifRow, #giftsRow, #couponsRow, #statsRow, #srvSettings, #srvFeedback, #srvAnnounce, #srvSupport, #srvGuide, #srvAbout"
    );

    if (menuOrSrv) {
      const label = menuOrSrv.textContent.trim().split("\n")[0];
      const msg = document.getElementById("walletModalMsg");

      if (
        msg &&
        document.getElementById("walletModal")?.style.display === "flex"
      ) {
        msg.textContent = `${label} — Coming soon.`;
      }
    }
  });

  document.addEventListener("gz:history-filter", (e) => {
    state.historyType = e.detail?.type || "all";
    renderHistory();
  });

  document.addEventListener("gz:wallet-loaded", (e) => {
    updateWalletUI(e.detail || {});
  });

  document.addEventListener("gz:transactions-loaded", (e) => {
    state.transactions = Array.isArray(e.detail?.transactions)
      ? e.detail.transactions
      : [];

    renderHistory();
  });

  // প্রাথমিক রেন্ডার
  renderHistory();
})();
