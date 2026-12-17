
/* =====================================
   GAMEZORA - FIREBASE AUTHENTICATION
===================================== */

// CREATE EMAIL ACCOUNT
async function registerUser(email, password) {
  email = email.trim().toLowerCase();

  try {
    const credential = await auth.createUserWithEmailAndPassword(
      email,
      password
    );

    const user = credential.user;

    await db.collection("Users").doc(user.uid).set({
      uid: user.uid,
      email: email,
      name: email.split("@")[0],
      emailVerified: false,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    await user.sendEmailVerification();
    await auth.signOut();

    return true;

  } catch (error) {
    console.error("Registration error:", error);
    throw error;
  }
}


// LOGIN WITH EMAIL AND PASSWORD
async function loginUser(email, password) {
  email = email.trim().toLowerCase();

  try {
    const credential = await auth.signInWithEmailAndPassword(
      email,
      password
    );

    const user = credential.user;

    await user.reload();
    await user.getIdToken(true);

    if (!user.emailVerified) {
      await auth.signOut();
      throw new Error(
        "আপনার Email Verify হয়নি। Inbox থেকে Verification Link খুলুন।"
      );
    }

    await db.collection("Users").doc(user.uid).set({
      email: email,
      emailVerified: true,
      lastLogin: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    return true;

  } catch (error) {
    console.error("Login error:", error);
    throw error;
  }
}


// FORGOT PASSWORD
async function resetPassword(email) {
  email = email.trim().toLowerCase();

  if (!email) {
    throw new Error("আপনার Email Address লিখুন।");
  }

  try {
    await auth.sendPasswordResetEmail(email);
    return true;

  } catch (error) {
    console.error("Password reset error:", error);
    throw error;
  }
}


// LOGOUT
async function logoutUser() {
  try {
    await auth.signOut();
    return true;

  } catch (error) {
    console.error("Logout error:", error);
    throw error;
  }
}
