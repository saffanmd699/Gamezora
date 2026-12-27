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
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
    return;
  }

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
      new CustomEvent("gz:history-filter", { detail: { type } })
    );
    return;
  }

  const modal = document.getElementById("walletModal");
  if (!modal) return;

  if (e.target.closest("#closeWalletModal") || e.target === modal) {
    modal.style.display = "none";
  }
});

async function copyAdminBkash(buttonEl, defaultText, copiedText) {
  const num = (document.getElementById("adminBkash")?.textContent || "").trim();
  if (!num || !buttonEl) return;

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(num);
      buttonEl.textContent = copiedText;
      setTimeout(() => {
        buttonEl.textContent = defaultText;
      }, 1400);
    } else {
      window.prompt("Copy bKash number:", num);
    }
  } catch (error) {
    window.prompt("Copy bKash number:", num);
  }
}

const quickCopyBtn = document.getElementById("quickCopyBtn");
if (quickCopyBtn) {
  quickCopyBtn.addEventListener("click", function () {
    copyAdminBkash(quickCopyBtn, "Copy bKash", "✓ Copied!");
  });
}

const copyBkashBtn = document.getElementById("copyBkashBtn");
if (copyBkashBtn) {
  copyBkashBtn.addEventListener("click", function () {
    copyAdminBkash(copyBkashBtn, "COPY", "COPIED");
  });
}
