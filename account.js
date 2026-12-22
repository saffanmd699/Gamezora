document.addEventListener("DOMContentLoaded", function() {

  const accountButton = document.getElementById("accountButton");

  if (!accountButton) return;

  let checking = false;

  accountButton.addEventListener("click", function(event) {
    event.preventDefault();

    if (checking) return;
    checking = true;

    accountButton.style.pointerEvents = "none";

    auth.onAuthStateChanged(function(user) {
      if (user) {
        window.location.href = "./profile.html";
      } else {
        window.location.href = "./login.html";
      }
    });
  });

});
