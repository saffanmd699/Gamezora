
/* =====================================
   GAMEZORA - FIREBASE AUTHENTICATION
===================================== */

// CREATE NEW ACCOUNT
async function registerUser(email, password) {
  email = email.trim().toLowerCase();

  try {
    const credential = await auth.createUserWithEmailAndPassword(
      email,
      password
    );

    const user = credential.user;

    // Save user information in Firestore
    await db.collection("Users").doc(user.uid).set({
      uid: user.uid,
      email: email,
      name: email.split("@")[0],
      emailVerified: false,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    // Send verification email
    await user.sendEmailVerification();

    // Sign out until email is verified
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

    // Refresh verification status
    await user.reload();

    if (!auth.currentUser.emailVerified) {
      await auth.signOut();

      throw new Error(
        "আপনার Email এখনো Verify হয়নি। Email inbox থেকে verification করুন।"
      );
    }

    // Update verified status in Firestore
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
    throw new Error("আপনার Email address লিখুন।");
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
