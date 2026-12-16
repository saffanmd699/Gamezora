
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>GameZora - Premium Gaming</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>

<div class="auth-container">
  <div class="logo">GAME<span>ZORA</span></div>
  <p class="subtitle">Your Ultimate Gaming Destination</p>

  <div class="tabs">
    <button id="loginTab" class="active" onclick="showForm('login')">Login</button>
    <button id="registerTab" onclick="showForm('register')">Register</button>
  </div>

  <div id="loginForm">
    <h2>Welcome Back</h2>
    <p>Login to your GameZora account</p>
    <input id="loginEmail" type="email" placeholder="Email address">
    <input id="loginPassword" type="password" placeholder="Password">
    <button class="main-btn" onclick="login()">Login</button>
    <button class="link-btn" onclick="resetPassword()">Forgot Password?</button>
  </div>

  <div id="registerForm" class="hidden">
    <h2>Create Account</h2>
    <p>Join the GameZora community</p>
    <input id="registerName" type="text" placeholder="Full name">
    <input id="registerEmail" type="email" placeholder="Email address">
    <input id="registerPassword" type="password" placeholder="Create password">
    <button class="main-btn" onclick="register()">Create Account</button>
  </div>

  <div class="divider">OR</div>

  <h3>Phone Verification</h3>
  <input id="phoneNumber" type="tel" placeholder="+8801XXXXXXXXX">
  <div id="recaptcha-container"></div>
  <button class="secondary-btn" onclick="sendOTP()">Send OTP</button>
  <input id="otpCode" type="text" placeholder="Enter OTP">
  <button class="main-btn" onclick="verifyOTP()">Verify Phone</button>

  <p id="message"></p>
</div>

<div id="dashboard" class="hidden dashboard">
  <div class="logo">GAME<span>ZORA</span></div>
  <h1>Welcome to GameZora!</h1>
  <p id="userInfo"></p>
  <p>Your gaming journey starts here.</p>
  <button class="main-btn" onclick="logout()">Logout</button>
</div>

<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js"></script>
<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js"></script>
<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"></script>
<script src="firebase.js"></script>
<script src="auth.js"></script>
<script src="script.js"></script>

</body>
</html>




* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  min-height: 100vh;
  background: #080d1b;
  color: white;
  font-family: Arial, sans-serif;
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 20px;
}

.auth-container {
  width: 100%;
  max-width: 420px;
  background: #111a2e;
  border: 1px solid #263653;
  border-radius: 22px;
  padding: 28px;
  box-shadow: 0 15px 50px #0008;
}

.logo {
  text-align: center;
  font-size: 29px;
  font-weight: 900;
  letter-spacing: 2px;
  color: #fff;
}

.logo span {
  color: #00e5a0;
}

.subtitle {
  text-align: center;
  color: #91a3bd;
  margin: 10px 0 25px;
  font-size: 13px;
}

.tabs {
  display: flex;
  background: #091225;
  border-radius: 12px;
  padding: 5px;
  margin-bottom: 25px;
}

.tabs button {
  width: 50%;
  padding: 12px;
  border: none;
  border-radius: 9px;
  color: #aab8ca;
  background: transparent;
  font-weight: bold;
}

.tabs button.active {
  background: #00d99a;
  color: #071629;
}

h2 {
  margin-bottom: 8px;
}

h2 + p {
  color: #91a3bd;
  font-size: 13px;
  margin-bottom: 20px;
}

h3 {
  text-align: center;
  margin: 15px 0;
}

input {
  width: 100%;
  padding: 15px;
  margin: 8px 0;
  border: 1px solid #30425e;
  border-radius: 10px;
  background: #091225;
  color: white;
  outline: none;
}

input:focus {
  border-color: #00d99a;
}

button {
  cursor: pointer;
}

.main-btn, .secondary-btn {
  width: 100%;
  padding: 15px;
  margin-top: 12px;
  border: none;
  border-radius: 10px;
  background: #00d99a;
  color: #061629;
  font-size: 15px;
  font-weight: bold;
}

.secondary-btn {
  background: #243957;
  color: white;
}

.link-btn {
  display: block;
  margin: 15px auto;
  background: none;
  border: none;
  color: #00e5a0;
}

.divider {
  text-align: center;
  color: #71839d;
  margin: 22px 0;
}

.hidden {
  display: none !important;
}

.dashboard {
  width: 100%;
  max-width: 500px;
  text-align: center;
  background: #111a2e;
  padding: 30px;
  border-radius: 20px;
}

.dashboard h1 {
  margin: 30px 0 15px;
}

#message {
  text-align: center;
  margin-top: 15px;
  color: #00e5a0;
  font-size: 13px;
}





const firebaseConfig = {
  apiKey: "AIzaSyCxNkw7GVWMa8mIiwHvL7YFsL9WGmePSWA",
  authDomain: "gamezora-496ce.firebaseapp.com",
  projectId: "gamezora-496ce",
  storageBucket: "gamezora-496ce.firebasestorage.app",
  messagingSenderId: "650225596093",
  appId: "1:650225596093:web:6079a8843b3338d6d769d4",
  measurementId: "G-VQZ4PNVPFJ"
};

firebase.initializeApp(firebaseConfig);

const auth = firebase.auth();
const db = firebase.firestore();







function message(text) {
  document.getElementById("message").textContent = text;
}

function register() {
  const name = document.getElementById("registerName").value.trim();
  const email = document.getElementById("registerEmail").value.trim();
  const password = document.getElementById("registerPassword").value;

  if (!name || !email || password.length < 6) {
    return message("Enter your name, valid email and password (6+ characters).");
  }

  auth.createUserWithEmailAndPassword(email, password)
    .then(async result => {
      await result.user.updateProfile({ displayName: name });
      await db.collection("Users").doc(result.user.uid).set({
        name,
        email,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      message("Account created successfully!");
    })
    .catch(error => message(error.message));
}

function login() {
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;

  auth.signInWithEmailAndPassword(email, password)
    .then(() => message("Login successful!"))
    .catch(error => message(error.message));
}

function resetPassword() {
  const email = document.getElementById("loginEmail").value.trim();

  if (!email) return message("Enter your email first.");

  auth.sendPasswordResetEmail(email)
    .then(() => message("Password reset email sent."))
    .catch(error => message(error.message));
}

let confirmationResult;

function sendOTP() {
  const phone = document.getElementById("phoneNumber").value.trim();

  if (!phone) return message("Enter your phone number.");

  window.recaptchaVerifier = new firebase.auth.RecaptchaVerifier(
    "recaptcha-container",
    { size: "normal" }
  );

  window.recaptchaVerifier.render().then(() => {
    auth.signInWithPhoneNumber(phone, window.recaptchaVerifier)
      .then(result => {
        confirmationResult = result;
        message("OTP sent successfully.");
      })
      .catch(error => message(error.message));
  });
}

function verifyOTP() {
  const code = document.getElementById("otpCode").value.trim();

  if (!confirmationResult || !code) {
    return message("Send OTP and enter the code first.");
  }

  confirmationResult.confirm(code)
    .then(() => message("Phone verified successfully!"))
    .catch(error => message(error.message));
}

function logout() {
  auth.signOut();
}





function showForm(type) {
  document.getElementById("loginForm").classList.toggle("hidden", type !== "login");
  document.getElementById("registerForm").classList.toggle("hidden", type !== "register");

  document.getElementById("loginTab").classList.toggle("active", type === "login");
  document.getElementById("registerTab").classList.toggle("active", type === "register");
}

auth.onAuthStateChanged(user => {
  const dashboard = document.getElementById("dashboard");
  const authContainer = document.querySelector(".auth-container");

  if (user) {
    authContainer.classList.add("hidden");
    dashboard.classList.remove("hidden");
    document.getElementById("userInfo").textContent =
      user.displayName || user.email || user.phoneNumber || "GameZora Player";
  } else {
    dashboard.classList.add("hidden");
    authContainer.classList.remove("hidden");
  }
});

