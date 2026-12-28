(function () {
  "use strict";

  document.addEventListener("click", function (e) {
    const target = e.target;

    if (!target || typeof target.closest !== "function") return;

    // SERVICE CENTER TOGGLE
    const serviceBtn = target.closest("#serviceToggleBtn");

    if (serviceBtn) {
      const sec = document.getElementById("serviceSection");

      if (sec) {
        const isOpen = sec.classList.toggle("is-open");
        serviceBtn.setAttribute("aria-expanded", String(isOpen));
      }

      return;
    }

    // AMOUNT CHIPS
    const chip = target.closest(".gz-chip");

    if (chip) {
      const row = chip.closest(".gz-chips");

      if (row) {
        row.querySelectorAll(".gz-chip").forEach(function (btn) {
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

    // MODAL CLOSE
    const modal = document.getElementById("walletModal");

    if (!modal) return;

    if (
      target.closest("#closeWalletModal") ||
      target === modal
    ) {
      modal.style.display = "none";
    }
  });

  /*
    HISTORY FILTER wallet.js পরিচালনা করবে।
    bKash Copy wallet.js পরিচালনা করবে।
  */

})();
