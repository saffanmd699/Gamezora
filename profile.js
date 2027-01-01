
document.addEventListener("DOMContentLoaded", function() {
  "use strict";

  const profileName = document.getElementById("profileName");
  const profileEmail = document.getElementById("profileEmail");
  const profileAvatar = document.getElementById("profileAvatar");
  const accountStatus = document.getElementById("accountStatus");
  const referralId = document.getElementById("referralId");
  const referralLink = document.getElementById("referralLink");
  const referralCount = document.getElementById("referralCount");
  const referralMembers = document.getElementById("referralMembers");
  const profileMessage = document.getElementById("profileMessage");
  const logoutButton = document.getElementById("logoutButton");

  function showMessage(message, type) {
    if (!profileMessage) return;
    profileMessage.textContent = message;
    profileMessage.className = type;
  }

  async function copyText(value) {
    try {
      await navigator.clipboard.writeText(value);
      showMessage("Copied successfully!", "success");
    } catch (error) {
      showMessage("Copy করা যায়নি। লিংকটি নিজে কপি করুন।", "error");
    }
  }

  const copyReferralId = document.getElementById("copyReferralId");
  const copyReferralLink = document.getElementById("copyReferralLink");

  if (copyReferralId) {
    copyReferralId.addEventListener("click", function() {
      const value = referralId.textContent.trim();

      if (value && value !== "Loading...") {
        copyText(value);
      }
    });
  }

  if (copyReferralLink) {
    copyReferralLink.addEventListener("click", function() {
      const value = referralLink.value.trim();

      if (value && value !== "Loading...") {
        copyText(value);
      }
    });
  }

  async function loadProfile(user) {
    try {
      const userRef = db.collection("Users").doc(user.uid);
      const userDoc = await userRef.get();

      if (!userDoc.exists) {
        throw new Error("Account information পাওয়া যায়নি।");
      }

      const data = userDoc.data();

      const name = data.name || "GameZora Member";
      const email =
        data.email || data.phone || user.email || "Phone Account";

      profileName.textContent = name;
      profileEmail.textContent = email;
      profileAvatar.textContent = name.charAt(0).toUpperCase();

      accountStatus.textContent =
        data.authType === "phone"
          ? "PHONE VERIFIED"
          : user.emailVerified
            ? "EMAIL VERIFIED"
            : "EMAIL NOT VERIFIED";

      const code = data.referralCode || user.uid;

      referralId.textContent = code;

      const link = new URL("./register.html", window.location.href);
      link.searchParams.set("ref", code);

      referralLink.value = link.href;

      const membersQuery = await db.collection("Users")
        .where("referredBy", "==", user.uid)
        .get();

      referralCount.textContent = membersQuery.size;
      referralMembers.innerHTML = "";

      if (membersQuery.empty) {
        referralMembers.innerHTML =
          '<p class="empty-message">No referred members yet.</p>';
      } else {
        membersQuery.forEach(function(doc) {
          const member = doc.data();

          const item = document.createElement("div");
          item.className = "member-item";

          const memberName = document.createElement("strong");
          memberName.textContent =
            member.name || "GameZora Member";

          const memberType = document.createElement("span");
          memberType.textContent =
            member.authType === "phone"
              ? "Phone Account"
              : "Email Account";

          item.appendChild(memberName);
          item.appendChild(memberType);

          referralMembers.appendChild(item);
        });
      }

    } catch (error) {
      console.error("Profile error:", error);
      showMessage(
        error.message || "Profile load করা যায়নি।",
        "error"
      );
    }
  }

  auth.onAuthStateChanged(async function(user) {

    if (!user) {
      window.location.replace("./login.html");
      return;
    }

    await loadProfile(user);
  });

  // LOGOUT
  if (logoutButton) {
    logoutButton.addEventListener("click", async function() {

      logoutButton.disabled = true;
      logoutButton.textContent = "PLEASE WAIT...";

      try {
        await logoutUser();

        // Login session marker পরিষ্কার
        try {
          sessionStorage.removeItem("gz_login_completed");
        } catch (error) {
          console.warn("Session cleanup:", error);
        }

        // Logout শেষে Login পেজ
        window.location.replace("./login.html");

      } catch (error) {
        console.error("Logout error:", error);

        showMessage(
          "Logout করা যায়নি। আবার চেষ্টা করুন।",
          "error"
        );

        logoutButton.disabled = false;
        logoutButton.textContent = "LOG OUT";
      }
    });
  }

});
