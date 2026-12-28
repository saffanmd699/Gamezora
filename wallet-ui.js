
(function () {
  "use strict";

  // AMOUNT CHIPS
  document.addEventListener("click", function (e) {
    const chip = e.target.closest(".gz-chip");

    if (chip) {
      const row = chip.closest(".gz-chips");

      if (row) {
        row.querySelectorAll(".gz-chip").forEach((btn) => {
          btn.classList.remove("is-active");
        });

        chip.classList.add("is-active");

        const input = document.getElementById(row.dataset.target);

        if (input && chip.dataset.amt) {
          input.value = chip.dataset.amt;
          input.dispatchEvent(new Event("input", {
            bubbles: true
          }));
        }
      }

      return;
    }

    // HISTORY FILTER
    const histCard = e.target.closest(".gz-hist-card");

    if (histCard) {
      document.querySelectorAll(".gz-hist-card").forEach((card) => {
        card.classList.remove("is-active");
      });

      histCard.classList.add("is-active");

      const type = histCard.dataset.historyType || "all";

      const titles = {
        all: "Recent Transaction History",
        deposit: "Recent Deposit History",
        withdraw: "Recent Withdraw History",
        game: "Recent Game History"
      };

      const titleEl = document.getElementById("historySectionTitle");

      if (titleEl) {
        titleEl.textContent = titles[type] || "Recent History";
      }

      document.dispatchEvent(
        new CustomEvent("gz:history-filter", {
          detail: { type }
        })
      );

      return;
    }

    // MODAL CLOSE
    const modal = document.getElementById("walletModal");

    if (!modal) return;

    if (
      e.target.closest("#closeWalletModal") ||
      e.target === modal
    ) {
      modal.style.display = "none";
    }
  });

  // PENDING BALANCE SYNC
  const pendingSource = document.getElementById("pendingBalance");
  const pendingCard = document.getElementById("pendingBalanceCard");

  if (pendingSource && pendingCard) {
    const syncPendingBalance = () => {
      pendingCard.textContent = pendingSource.textContent;
    };

    syncPendingBalance();

    const pendingObserver = new MutationObserver(syncPendingBalance);

    pendingObserver.observe(pendingSource, {
      childList: true,
      characterData: true,
      subtree: true
    });
  }

  /*
    IMPORTANT:
    এখানে quickCopyBtn বা copyBkashBtn-এর
    কোনো click event রাখা হয়নি।

    bKash Copy কাজ শুধু wallet.js পরিচালনা করবে।
    ফলে লোগো আর মুছে যাবে না।
  */

})();
