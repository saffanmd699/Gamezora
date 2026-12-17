
/* =====================================
   GAMEZORA - MAIN SCRIPT
===================================== */

document.addEventListener("DOMContentLoaded", () => {
  const $ = (id) => document.getElementById(id);

  const authForms = $("authForms");
  const userPanel = $("userPanel");
  const authMessage = $("authMessage");

  let confirmationResult = null;
  let recaptchaVerifier = null;
  let authMode = "login";

  function message(text, error = false) {
    if (!authMessage) return;
    authMessage.textContent = text;
    authMessage.style.color = error ? "#ff7777" : "#ffe49a";
  }

  // LOGIN / REGISTER MODE
  function setAuthMode(mode) {
    authMode = mode;

    $("showLogin").classList.toggle("active", mode === "login");
    $("showRegister").classList.toggle("active", mode === "register");

    $("confirmWrap").hidden = mode !== "register";
    $("loginBtn").hidden = mode !== "login";
    $("registerBtn").hidden = mode !== "register";
    $("resetBtn").hidden = mode !== "login";

    $("password").autocomplete =
      mode === "login" ? "current-password" : "new-password";

    message("");
  }

  $("showLogin")?.addEventListener("click", () => {
    setAuthMode("login");
  });

  $("showRegister")?.addEventListener("click", () => {
    setAuthMode("register");
  });

  // EMAIL / PHONE TABS
  document.querySelectorAll("[data-auth-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll("[data-auth-tab]").forEach((item) => {
        item.classList.remove("active");
      });

      tab.classList.add("active");

      const isEmail = tab.dataset.authTab === "email";

      $("emailPanel").hidden = !isEmail;
      $("phonePanel").hidden = isEmail;

      message("");
    });
  });

  // EMAIL LOGIN
  $("loginBtn")?.addEventListener("click", async () => {
    const email = $("email").value.trim();
    const password = $("password").value;

    if (!email || !password) {
      return message("Email এবং Password লিখুন।", true);
    }

    try {
      $("loginBtn").disabled = true;
      message("Logging in...");

      await loginUser(email, password);

      message("Login successful!");
    } catch (error) {
      message(error.message || "Login failed.", true);
    } finally {
      $("loginBtn").disabled = false;
    }
  });

  // EMAIL REGISTRATION
  $("registerBtn")?.addEventListener("click", async () => {
    const email = $("email").value.trim();
    const password = $("password").value;
    const confirmPassword = $("confirmPassword").value;

    if (!email || !password || !confirmPassword) {
      return message("সবগুলো ঘর পূরণ করুন।", true);
    }

    if (password.length < 6) {
      return message("Password কমপক্ষে ৬ অক্ষরের হতে হবে।", true);
    }

    if (password !== confirmPassword) {
      return message("দুটি Password মিলছে না।", true);
    }

    try {
      $("registerBtn").disabled = true;
      message("Creating your account...");

      await registerUser(email, password);

      $("password").value = "";
      $("confirmPassword").value = "";

      message("Account তৈরি হয়েছে। Gmail Inbox থেকে Verification Link খুলুন।");
      setAuthMode("login");

    } catch (error) {
      message(error.message || "Account creation failed.", true);
    } finally {
      $("registerBtn").disabled = false;
    }
  });

  // FORGOT PASSWORD
  $("resetBtn")?.addEventListener("click", async () => {
    const email = $("email").value.trim();

    if (!email) {
      return message("প্রথমে আপনার Email লিখুন।", true);
    }

    try {
      $("resetBtn").disabled = true;
      message("Sending password reset email...");

      await resetPassword(email);

      message("Password reset link আপনার Email-এ পাঠানো হয়েছে।");
    } catch (error) {
      message(error.message || "Reset failed.", true);
    } finally {
      $("resetBtn").disabled = false;
    }
  });

  // PHONE RECAPTCHA
  async function setupRecaptcha() {
    if (recaptchaVerifier) {
      return recaptchaVerifier;
    }

    recaptchaVerifier = new firebase.auth.RecaptchaVerifier(
      "recaptcha-container",
      {
        size: "normal"
      }
    );

    await recaptchaVerifier.render();

    return recaptchaVerifier;
  }

  function clearRecaptcha() {
    if (recaptchaVerifier) {
      recaptchaVerifier.clear();
      recaptchaVerifier = null;
    }
  }

  // SEND PHONE OTP
  $("sendOtpBtn")?.addEventListener("click", async () => {
    const phone = $("phoneNumber").value.trim();

    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      return message(
        "Country code সহ সঠিক নম্বর লিখুন। যেমন +8801XXXXXXXXX",
        true
      );
    }

    try {
      $("sendOtpBtn").disabled = true;
      message("Preparing phone verification...");

      const verifier = await setupRecaptcha();

      confirmationResult = await auth.signInWithPhoneNumber(
        phone,
        verifier
      );

      $("otpSection").hidden = false;
      message("OTP পাঠানো হয়েছে। SMS চেক করুন।");

    } catch (error) {
      console.error("Phone OTP error:", error);
      message(error.message || "OTP পাঠানো যায়নি।", true);

      confirmationResult = null;
      clearRecaptcha();

    } finally {
      $("sendOtpBtn").disabled = false;
    }
  });

  // VERIFY PHONE OTP
  $("verifyOtpBtn")?.addEventListener("click", async () => {
    const otp = $("otpCode").value.trim();

    if (!/^\d{6}$/.test(otp)) {
      return message("৬ সংখ্যার OTP লিখুন।", true);
    }

    if (!confirmationResult) {
      return message("প্রথমে OTP পাঠান।", true);
    }

    try {
      $("verifyOtpBtn").disabled = true;
      message("Verifying OTP...");

      const result = await confirmationResult.confirm(otp);
      const user = result.user;

      await user.getIdToken(true);

      const userRef = db.collection("Users").doc(user.uid);
      const userDoc = await userRef.get();

      if (!userDoc.exists) {
        await userRef.set({
          phoneNumber: user.phoneNumber,
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      }

      $("otpCode").value = "";
      $("otpSection").hidden = true;
      confirmationResult = null;

      message("Phone verification successful!");

    } catch (error) {
      console.error("OTP verification error:", error);
      message(error.message || "OTP সঠিক নয়।", true);

    } finally {
      $("verifyOtpBtn").disabled = false;
    }
  });

  // LOGOUT
  $("logoutBtn")?.addEventListener("click", async () => {
    try {
      await logoutUser();
      message("Logged out successfully.");
    } catch (error) {
      message(error.message || "Logout failed.", true);
    }
  });

  // AUTH STATE
  auth.onAuthStateChanged((user) => {
    if (user) {
      if (authForms) authForms.hidden = true;
      if (userPanel) userPanel.hidden = false;

      if ($("userEmail")) {
        $("userEmail").textContent =
          user.email || user.phoneNumber || "GameZora Player";
      }
    } else {
      if (authForms) authForms.hidden = false;
      if (userPanel) userPanel.hidden = true;
    }
  });

  // GAME SYSTEM
  const gameArea = $("gameArea");
  const gameTitle = $("gameTitle");
  const gameDescription = $("gameDescription");
  const gameContent = $("gameContent");

  function openGame(title, description, content) {
    gameTitle.textContent = title;
    gameDescription.textContent = description;
    gameContent.innerHTML = content;
    gameArea.hidden = false;
    gameArea.scrollIntoView({ behavior: "smooth" });
  }

  // COLOR CHALLENGE
  function colorGame() {
    const colors = ["Red", "Blue", "Green", "Yellow", "Purple", "Orange"];
    const answer = colors[Math.floor(Math.random() * colors.length)];

    openGame(
      "Color Challenge",
      "সঠিক রংটি বেছে নিন।",
      `
        <h3 style="margin:15px">কোন রংটি সঠিক?</h3>
        <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:10px">
          ${colors.map(color => `
            <button class="secondary-btn color-choice"
              data-color="${color}"
              style="background:${color.toLowerCase()};color:#111;padding:15px 22px">
              ${color}
            </button>
          `).join("")}
        </div>
        <p id="colorResult" style="margin-top:20px"></p>
        <button class="primary-btn" id="newColor">New Round</button>
      `
    );

    gameContent.querySelectorAll(".color-choice").forEach(button => {
      button.addEventListener("click", () => {
        $("colorResult").textContent =
          button.dataset.color === answer
            ? "🎉 সঠিক উত্তর!"
            : "❌ আবার চেষ্টা করুন!";
      });
    });

    $("newColor").addEventListener("click", colorGame);
  }

  // LUCKY SPIN
  function spinGame() {
    openGame(
      "Lucky Spin",
      "চাকা ঘুরিয়ে একটি মজার ফলাফল দেখুন।",
      `
        <div id="spinWheel" style="
          width:180px;height:180px;margin:20px auto;
          border-radius:50%;
          display:grid;place-items:center;
          background:conic-gradient(#ffcc33 0 60deg,#8b5cf6 60deg 120deg,#2878ff 120deg 180deg,#00c985 180deg 240deg,#ff4d75 240deg 300deg,#ff9d28 300deg);
          border:7px solid #fff;box-shadow:0 0 25px #f5c451">
          <span style="font-size:35px">🎡</span>
        </div>
        <button id="spinButton" class="primary-btn">SPIN NOW</button>
        <h3 id="spinResult" style="margin-top:20px"></h3>
      `
    );

    $("spinButton").addEventListener("click", () => {
      const wheel = $("spinWheel");
      const button = $("spinButton");
      const results = ["Amazing!", "Great!", "Super!", "Excellent!", "Well Done!"];

      button.disabled = true;
      wheel.style.transition = "transform 3s ease-out";
      wheel.style.transform = `rotate(${1440 + Math.random() * 360}deg)`;

      setTimeout(() => {
        $("spinResult").textContent =
          "🎉 " + results[Math.floor(Math.random() * results.length)];
        button.disabled = false;
      }, 3100);
    });
  }

  // ROCKET ARCADE
  function rocketGame() {
    openGame(
      "Rocket Arcade",
      "রকেট থামানোর সঠিক সময় অনুমান করুন।",
      `
        <div style="font-size:75px;margin:20px" id="rocket">🚀</div>
        <h2 id="rocketStatus">Ready?</h2>
        <button id="rocketStart" class="primary-btn">START</button>
        <button id="rocketStop" class="secondary-btn" disabled>STOP</button>
        <p id="rocketResult" style="margin-top:15px"></p>
      `
    );

    let timer = null;
    let started = 0;
    let multiplier = 1;

    $("rocketStart").addEventListener("click", () => {
      started = Date.now();
      multiplier = 1;
      $("rocketStart").disabled = true;
      $("rocketStop").disabled = false;
      $("rocketStatus").textContent = "🚀 Rocket Flying!";

      timer = setInterval(() => {
        multiplier = 1 + (Date.now() - started) / 3000;
        $("rocketStatus").textContent = multiplier.toFixed(2) + "x";
      }, 100);
    });

    $("rocketStop").addEventListener("click", () => {
      clearInterval(timer);
      $("rocketStop").disabled = true;
      $("rocketStart").disabled = false;
      $("rocketStatus").textContent = "Rocket Stopped!";
      $("rocketResult").textContent =
        "আপনার সময়: " + multiplier.toFixed(2) + "x";
    });
  }

  // NUMBER MASTER
  function numberGame() {
    const secret = Math.floor(Math.random() * 100) + 1;
    let attempts = 0;

    openGame(
      "Number Master",
      "১ থেকে ১০০ এর মধ্যে সঠিক সংখ্যাটি অনুমান করুন।",
      `
        <input id="numberGuess" type="number" min="1" max="100"
          placeholder="Enter a number"
          style="padding:15px;border-radius:10px;width:100%;max-width:300px">
        <button id="guessButton" class="primary-btn">GUESS</button>
        <p id="numberResult" style="margin-top:20px"></p>
        <p id="attemptCount"></p>
        <button id="numberNew" class="secondary-btn">New Game</button>
      `
    );

    $("guessButton").addEventListener("click", () => {
      const guess = Number($("numberGuess").value);

      if (!guess || guess < 1 || guess > 100) {
        $("numberResult").textContent = "১ থেকে ১০০ এর মধ্যে সংখ্যা দিন।";
        return;
      }

      attempts++;

      if (guess === secret) {
        $("numberResult").textContent = "🎉 অভিনন্দন! সঠিক উত্তর!";
      } else if (guess < secret) {
        $("numberResult").textContent = "আরও বড় সংখ্যা দিন।";
      } else {
        $("numberResult").textContent = "আরও ছোট সংখ্যা দিন।";
      }

      $("attemptCount").textContent = "চেষ্টা: " + attempts;
    });

    $("numberNew").addEventListener("click", numberGame);
  }

  // GAME BUTTONS
  document.querySelectorAll("[data-game]").forEach(button => {
    button.addEventListener("click", () => {
      const games = {
        color: colorGame,
        spin: spinGame,
        rocket: rocketGame,
        number: numberGame
      };

      games[button.dataset.game]?.();
    });
  });

  // CLOSE GAME
  $("closeGame")?.addEventListener("click", () => {
    gameArea.hidden = true;
    gameContent.innerHTML = "";
  });

  // INITIAL MODE
  setAuthMode("login");

});
