
async function registerUser() {
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;
  const message = document.getElementById("authMessage");

  if (!email || !password) {
    message.textContent = "Please enter email and password.";
    return;
  }

  if (password.length < 6) {
    message.textContent = "Password must be at least 6 characters.";
    return;
  }

  try {
    message.textContent = "Creating your account...";

    const result = await auth.createUserWithEmailAndPassword(
      email,
      password
    );

    await db.collection("Users").doc(result.user.uid).set({
      email: result.user.email,
      name: "",
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    message.textContent = "Account created successfully!";
  } catch (error) {
    message.textContent = error.message;
  }
}

async function loginUser() {
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;
  const message = document.getElementById("authMessage");

  try {
    message.textContent = "Logging in...";

    await auth.signInWithEmailAndPassword(email, password);

    message.textContent = "Login successful!";
  } catch (error) {
    message.textContent = error.message;
  }
}

async function resetPassword() {
  const email = document.getElementById("email").value.trim();
  const message = document.getElementById("authMessage");

  if (!email) {
    message.textContent = "Enter your email address first.";
    return;
  }

  try {
    await auth.sendPasswordResetEmail(email);
    message.textContent = "Password reset link sent to your email.";
  } catch (error) {
    message.textContent = error.message;
  }
}

async function logoutUser() {
  try {
    await auth.signOut();
  } catch (error) {
    document.getElementById("authMessage").textContent = error.message;
  }
}
