(function () {
  "use strict";

  const firebaseConfig = {
    apiKey: "AIzaSyCxNkw7GVWMa8mIiwHvL7YFsL9WGmePSWA",
    authDomain: "gamezora-496ce.firebaseapp.com",
    projectId: "gamezora-496ce",
    storageBucket: "gamezora-496ce.firebasestorage.app",
    messagingSenderId: "650225596093",
    appId: "1:650225596093:web:6079a8843b3338d6d769d4",
    measurementId: "G-VQZ4PNVPFJ"
  };

  if (window.firebase && typeof firebase.initializeApp === "function") {
    if (!firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }
    window.auth = firebase.auth();
    if (typeof firebase.firestore === "function") {
      window.db = firebase.firestore();
    }
  }
})();
