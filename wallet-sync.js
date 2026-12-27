(function () {
  const pendingSource = document.getElementById("pendingBalance");
  const pendingCard = document.getElementById("pendingBalanceCard");

  if (!pendingSource || !pendingCard) return;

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
})();
