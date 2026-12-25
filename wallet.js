(function () {
  const state = {
    historyType: "all",
    transactions: [],
    bkashNumber: "01354055665"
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

    if (mainEl) {
      mainEl.textContent = formatBdt(wallet.available_balance_paisa ?? wallet.balance_paisa ?? 0);
    }
    if (bonusEl) {
      bonusEl.textContent = formatBdt(wallet.bonus_balance_paisa ?? 0);
    }
    if (pendingEl) {
      pendingEl.textContent = formatBdt(wallet.pending_balance_paisa ?? 0);
    }
    if (data.bkashNumber || data.bkash_number) {
      state.bkashNumber = String(data.bkashNumber || data.bkash_number).trim();
      if (adminBkashEl) adminBkashEl.textContent = state.bkashNumber;
    }
  }

  function renderHistory() {
    const listEl = document.getElementById("depositHistoryList");
    const countEl = document.getElementById("depositHistoryCount");
    const txListEl = document.getElementById("txList");
    if (!listEl || !countEl) return;

    const filtered = state.transactions.filter((tx) => {
      if (state.historyType === "all") return true;
      return inferType(tx) === state.historyType;
    });

    countEl.textContent = String(filtered.length);

    if (!filtered.length) {
      listEl.innerHTML = `<div class="empty">No history records yet.</div>`;
    } else {
      listEl.innerHTML = filtered
        .map((tx) => {
          const type = inferType(tx);
          const status = inferStatus(tx);
          const ref = tx.reference_id || tx.trx_id || tx.id || "";
          const sign = type === "withdraw" ? "-" : "+";
          const amount = formatBdt(Math.abs(Number(tx.amount_paisa || 0)));
          const time = tx.created_at ? new Date(tx.created_at).toLocaleString() : "";

          return `
            <div class="gz-history-item" data-type="${type}">
              <div>
                <strong>${type.toUpperCase()}</strong>
                <div class="empty" style="padding:2px 0 0;text-align:left;font-size:11px;">
                  ${ref ? `Ref: ${ref}` : ""}${time ? ` • ${time}` : ""}
                </div>
              </div>
              <div style="text-align:right;">
                <div style="font-weight:800;font-size:13px;">${sign}${amount}</div>
                <span class="gz-status ${status}">${status}</span>
              </div>
            </div>
          `;
        })
        .join("");
    }

    if (txListEl) {
      txListEl.textContent = state.transactions.length
        ? `Total records: ${state.transactions.length}`
        : "No transaction records available.";
    }
  }

  function openModal(mode) {
    const modal = document.getElementById("walletModal");
    const title = document.getElementById("walletModalTitle");
    const depForm = document.getElementById("depositForm");
    const wdForm = document.getElementById("withdrawForm");
    const msg = document.getElementById("walletModalMsg");
    if (!modal) return;

    if (msg) msg.textContent = "";
    if (mode === "withdraw") {
      if (title) title.textContent = "WITHDRAW";
      if (depForm) depForm.style.display = "none";
      if (wdForm) wdForm.style.display = "block";
    } else {
      if (title) title.textContent = "DEPOSIT";
      if (depForm) depForm.style.display = "block";
      if (wdForm) wdForm.style.display = "none";
    }
    modal.style.display = "flex";
  }

  document.addEventListener("click", async (e) => {
    if (e.target.closest("#depositBtn")) {
      openModal("deposit");
      return;
    }
    if (e.target.closest("#withdrawBtn")) {
      openModal("withdraw");
      return;
    }
    if (e.target.closest("#copyBkashBtn")) {
      try {
        await navigator.clipboard?.writeText(state.bkashNumber);
        const msg = document.getElementById("walletModalMsg");
        if (msg) msg.textContent = "bKash number copied!";
      } catch (_) {}
      return;
    }

    const histCard = e.target.closest(".gz-hist-card");
    if (histCard) {
      document.querySelectorAll(".gz-hist-card").forEach((c) => c.classList.remove("is-active"));
      histCard.classList.add("is-active");
      state.historyType = histCard.dataset.historyType || "all";
      renderHistory();
      return;
    }

    const menuOrSrv = e.target.closest("#notifRow, #giftsRow, #couponsRow, #statsRow, #srvSettings, #srvFeedback, #srvAnnounce, #srvSupport, #srvGuide, #srvAbout");
    if (menuOrSrv) {
      const label = menuOrSrv.textContent.trim().split("\n")[0];
      const txListEl = document.getElementById("txList");
      if (txListEl) txListEl.textContent = `${label} — Coming soon.`;
    }
  });

  document.addEventListener("gz:wallet-loaded", (e) => {
    updateWalletUI(e.detail || {});
  });

  document.addEventListener("gz:transactions-loaded", (e) => {
    state.transactions = Array.isArray(e.detail?.transactions) ? e.detail.transactions : [];
    renderHistory();
  });

  // প্রাথমিক রেন্ডার
  renderHistory();
})();
