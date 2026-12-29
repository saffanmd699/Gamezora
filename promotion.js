
"use strict";

/* GAMEZORA PROMOTION PAGE */

document.addEventListener("DOMContentLoaded", function () {

  /* OFFICIAL GAMEZORA INVITE CODE */
  const OFFICIAL_INVITE_CODE = "GZ2026558877";

  /* OFFICIAL REGISTRATION PAGE */
  const REGISTER_PAGE =
    "https://saffanmd699.github.io/Gamezora/index.html";

  /* COPY FUNCTION */
  async function copyText(text, button) {

    try {
      await navigator.clipboard.writeText(text);

    } catch (error) {

      const input = document.createElement("textarea");

      input.value = text;
      input.style.position = "fixed";
      input.style.opacity = "0";

      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      input.remove();
    }

    const oldText = button.textContent;

    button.textContent = "COPIED";

    setTimeout(function () {
      button.textContent = oldText;
    }, 1500);
  }

  /* COPY OFFICIAL INVITE CODE */
  const copyCodeButton =
    document.getElementById("copyOfficialCode");

  if (copyCodeButton) {

    copyCodeButton.addEventListener("click", function () {

      copyText(OFFICIAL_INVITE_CODE, this);

    });
  }

  /* COPY OFFICIAL INVITATION LINK */
  const copyLinkButton =
    document.getElementById("copyOfficialLink");

  if (copyLinkButton) {

    copyLinkButton.addEventListener("click", function () {

      const link =
        REGISTER_PAGE +
        "?invite=" +
        encodeURIComponent(OFFICIAL_INVITE_CODE);

      copyText(link, this);

    });
  }

  /* DASHBOARD PLACEHOLDER VALUES */
  const agencyStats = {

    directRegister: 0,
    directDeposit: 0,
    teamRegister: 0,
    teamDeposit: 0,

    thisWeekCommission: 0,
    totalCommission: 0,

    directSubordinate: 0,
    teamSubordinate: 0

  };

  /* UPDATE DASHBOARD */
  Object.keys(agencyStats).forEach(function (key) {

    const element = document.getElementById(key);

    if (element) {
      element.textContent = agencyStats[key];
    }

  });

});
