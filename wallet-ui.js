
(function () {
  "use strict";

  // AMOUNT CHIPS
  document.addEventListener("click", function (e) {
    const target = e.target;
    if (!target || typeof target.closest !== "function") return;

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
    bKash Copy-ও wallet.js পরিচালনা করবে।
    এখানে ওই দুই ফিচারের কোনো click handler নেই।
  */

})();
