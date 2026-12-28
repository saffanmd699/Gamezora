
"use strict";

/* GAMEZORA PROMOTION PAGE */

document.addEventListener("DOMContentLoaded", function () {

  // REFERRAL BUTTON
  const referralButton = document.querySelector(".promotion-button");

  if (referralButton) {
    referralButton.addEventListener("click", function (event) {
      event.preventDefault();

      window.location.href = "./profile.html";
    });
  }

  // OFFER CARD INTERACTIONS
  const offerCards = document.querySelectorAll(".offer-card");

  offerCards.forEach(function (card) {
    card.addEventListener("click", function () {
      const title = card.querySelector("h3");

      if (!title) return;

      const offerName = title.textContent.trim();

      alert(
        offerName +
        "\n\nThis promotion is not currently configured. Please check again later."
      );
    });
  });

});
