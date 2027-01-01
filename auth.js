
/* =====================================
   GAMEZORA - EMAIL & PHONE AUTH
   WALLET LOGIN SESSION CONTROL
===================================== */

const GZ_LOGIN_SESSION_KEY = "gz_login_completed";

function clearWalletLoginSession() {
  try {
    sessionStorage.removeItem(GZ_LOGIN_SESSION_KEY);
  } catch (error) {
    console.error("Login session cleanup error:", error);
  }
}

function setWalletLoginSession() {
  try {
    sessionStorage.setItem(GZ_LOGIN_SESSION_KEY, "yes");
  } catch (error) {
    console.error("Login session setup error:", error);
    throw new Error("Login session তৈরি করা যায়নি। আবার চেষ্টা করুন।");
  }
}

function normalizePhone(value) {
  let phone = String(value || "").trim().replace(/[\s()-]/g, "");

  if (/^01[3-9]\d{8}$/.test(phone)) {
    phone = "+88" + phone;
  } else if (/^8801[3-9]\d{8}$/.test(phone)) {
    phone = "+" + phone;
  }

  if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
    throw new Error("সঠিক আন্তর্জাতিক ফরম্যাটে ফোন নম্বর লিখুন। বাংলাদেশে 01XXXXXXXXX লিখতে পারেন।");
  }

  return phone;
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

// Phone number-এর জন্য Firebase-এর অভ্যন্তরীণ login ID
function phoneLoginEmail(phone) {
  return "phone_" + phone.replace(/\D/g, "") + "@phone.gamezora.invalid";
}

function getRecaptchaVerifier() {
  let container = document.getElementById("recaptcha-container");

  if (!container) {
    container = document.createElement("div");
    container.id = "recaptcha-container";
    container.style.position = "fixed";
    container.style.left = "-10000px";
    container.style.top = "0";
    document.body.appendChild(container);
  }

  if (window.gzRecaptcha) {
    try {
      window.gzRecaptcha.clear();
    } catch (e) {}
  }

  window.gzRecaptcha = new firebase.auth.RecaptchaVerifier(
    "recaptcha-container",
    { size: "invisible" }
  );

  return window.gzRecaptcha;
}


// =====================================
// CREATE ACCOUNT
// =====================================

async function registerUser(identifier, password, referrerUid) {
  clearWalletLoginSession();

  identifier = identifier.trim();

  // EMAIL REGISTRATION
  if (isEmail(identifier)) {
    const email = identifier.toLowerCase();

    let credential;

    try {
      credential = await auth.createUserWithEmailAndPassword(
        email,
        password
      );
    } catch (error) {
      if (error.code === "auth/email-already-in-use") {
        throw new Error(
          "এই Gmail দিয়ে ইতিমধ্যে অ্যাকাউন্ট আছে। অনুগ্রহ করে Login করুন।"
        );
      }
      throw error;
    }

    const user = credential.user;

    const userData = {
      uid: user.uid,
      email: email,
      name: email.split("@")[0],
      authType: "email",
      emailVerified: false,
      referralCode: user.uid,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };

    if (referrerUid && referrerUid !== user.uid) {
      userData.referredBy = referrerUid;
    }

    await db.collection("Users").doc(user.uid).set(userData);

    const actionCodeSettings = {
      url: new URL("login.html", window.location.href).href,
      handleCodeInApp: false
    };

    await user.sendEmailVerification(actionCodeSettings);
    await auth.signOut();

    return {
      type: "email",
      message: "Registration successful! Gmail থেকে Verification Link খুলে Verify করুন। তারপর Login করুন।"
    };
  }

  // PHONE REGISTRATION
  const phone = normalizePhone(identifier);
  const internalEmail = phoneLoginEmail(phone);

  const credential = await auth.createUserWithEmailAndPassword(
    internalEmail,
    password
  );

  const user = credential.user;

  try {
    const verifier = getRecaptchaVerifier();

    const confirmation = await user.linkWithPhoneNumber(
      phone,
      verifier
    );

    const otp = window.prompt("আপনার ফোনে আসা ৬ সংখ্যার OTP লিখুন:");

    if (!otp || !/^\d{6}$/.test(otp.trim())) {
      throw new Error("সঠিক ৬ সংখ্যার OTP লিখুন।");
    }

    await confirmation.confirm(otp.trim());

    const userData = {
      uid: user.uid,
      phone: phone,
      authType: "phone",
      phoneVerified: true,
      referralCode: user.uid,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };

    if (referrerUid && referrerUid !== user.uid) {
      userData.referredBy = referrerUid;
    }

    await db.collection("Users").doc(user.uid).set(userData);

    await auth.signOut();

    return {
      type: "phone",
      message: "ফোন নম্বর যাচাই হয়েছে। আপনার GameZora অ্যাকাউন্ট তৈরি হয়েছে। এখন ফোন নম্বর ও Password দিয়ে Login করুন।"
    };

  } catch (error) {
    try {
      if (auth.currentUser) {
        await auth.currentUser.delete();
      }
    } catch (deleteError) {
      console.error("Account cleanup error:", deleteError);
    }

    throw error;

  } finally {
    if (window.gzRecaptcha) {
      try {
        window.gzRecaptcha.clear();
      } catch (e) {}

      window.gzRecaptcha = null;
    }
  }
}


// =====================================
// LOGIN WITH EMAIL OR PHONE
// =====================================

async function loginUser(identifier, password) {
  // নতুন Login চেষ্টা শুরু হলে পুরোনো অনুমতি মুছে যাবে
  clearWalletLoginSession();

  identifier = identifier.trim();

  let loginId;

  if (isEmail(identifier)) {
    loginId = identifier.toLowerCase();
  } else {
    const phone = normalizePhone(identifier);
    loginId = phoneLoginEmail(phone);
  }

  const credential = await auth.signInWithEmailAndPassword(
    loginId,
    password
  );

  const user = credential.user;

  // EMAIL VERIFICATION
  if (isEmail(identifier)) {
    await user.reload();

    if (!user.emailVerified) {
      await auth.signOut();
      clearWalletLoginSession();

      throw new Error(
        "আপনার Email Verify হয়নি। Gmail Inbox থেকে Verification Link খুলুন।"
      );
    }
  }

  // UPDATE LAST LOGIN
  await db.collection("Users").doc(user.uid).set({
    lastLogin: firebase.firestore.FieldValue.serverTimestamp()
  }, { merge: true });

  // সব যাচাই সফল হওয়ার পর Wallet Login অনুমতি
  setWalletLoginSession();

  return true;
}


// =====================================
// FORGOT PASSWORD
// =====================================

async function resetPassword(identifier) {
  clearWalletLoginSession();

  identifier = identifier.trim();

  // EMAIL RESET
  if (isEmail(identifier)) {
    await auth.sendPasswordResetEmail(
      identifier.toLowerCase()
    );

    return "আপনার Email-এ Password Reset Link পাঠানো হয়েছে।";
  }

  // PHONE RESET WITH OTP
  const phone = normalizePhone(identifier);

  const verifier = getRecaptchaVerifier();

  try {
    const confirmation = await auth.signInWithPhoneNumber(
      phone,
      verifier
    );

    const otp = window.prompt("আপনার ফোনে আসা ৬ সংখ্যার OTP লিখুন:");

    if (!otp || !/^\d{6}$/.test(otp.trim())) {
      throw new Error("সঠিক ৬ সংখ্যার OTP লিখুন।");
    }

    const phoneCredential =
      firebase.auth.PhoneAuthProvider.credential(
        confirmation.verificationId,
        otp.trim()
      );

    const result = await auth.signInWithCredential(phoneCredential);

    const newPassword = window.prompt(
      "আপনার নতুন Password লিখুন (কমপক্ষে ৬ অক্ষর):"
    );

    if (!newPassword || newPassword.length < 6) {
      throw new Error("Password কমপক্ষে ৬ অক্ষরের হতে হবে।");
    }

    await result.user.updatePassword(newPassword);
    await auth.signOut();

    clearWalletLoginSession();

    return "আপনার Password সফলভাবে পরিবর্তন হয়েছে। এখন নতুন Password দিয়ে Login করুন।";

  } finally {
    clearWalletLoginSession();

    if (window.gzRecaptcha) {
      try {
        window.gzRecaptcha.clear();
      } catch (e) {}

      window.gzRecaptcha = null;
    }
  }
}


// =====================================
// LOGOUT
// =====================================

async function logoutUser() {
  clearWalletLoginSession();

  await auth.signOut();

  return true;
}
