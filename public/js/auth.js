// Firebase Authentication Client-Side Logic

// Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyClCTRCV2SFmyFo3_LCJjj53BnaorFDwu0",
  authDomain: "frame-fusion-app.firebaseapp.com",
  projectId: "frame-fusion-app",
  storageBucket: "frame-fusion-app.firebasestorage.app",
  messagingSenderId: "825629277235",
  appId: "1:825629277235:web:f5bed4021bc65fb1a93746",
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const provider = new firebase.auth.GoogleAuthProvider();

// DOM Elements
const loginButton = document.getElementById("loginButton");
const logoutButton = document.getElementById("logoutButton");
const userInfo = document.getElementById("userInfo");
const userName = document.getElementById("userName");
const userAvatar = document.getElementById("userAvatar");

// Handle avatar image errors
if (userAvatar) {
  userAvatar.addEventListener("error", function () {
    this.style.display = "none";
  });
}

// Login with Google
if (loginButton) {
  loginButton.addEventListener("click", async () => {
    try {
      const result = await auth.signInWithPopup(provider);
      const user = result.user;

      // Get ID token
      const idToken = await user.getIdToken();

      // Send token to server
      const response = await fetch("/api/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ idToken }),
      });

      if (response.ok) {
        console.log("Login successful");
        // Redirect to dashboard
        window.location.href = "/dashboard";
      } else {
        console.error("Login failed");
        alert("Login failed. Please try again.");
      }
    } catch (error) {
      console.error("Error during login:", error);
      alert("Error during login: " + error.message);
    }
  });
}

// Logout
if (logoutButton) {
  logoutButton.addEventListener("click", async () => {
    try {
      await auth.signOut();
      window.location.href = "/";
    } catch (error) {
      console.error("Error during logout:", error);
    }
  });
}

// Auth state observer
auth.onAuthStateChanged(async (user) => {
  if (user) {
    // User is signed in
    if (userInfo) {
      userInfo.style.display = "flex";
    }
    if (loginButton) {
      loginButton.style.display = "none";
    }
    if (logoutButton) {
      logoutButton.style.display = "block";
    }

    // Fetch updated profile from server
    try {
      const idToken = await user.getIdToken();
      const response = await fetch("/api/profile", {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      });

      if (response.ok) {
        const profile = await response.json();
        // Use server profile data (which includes custom display_name)
        if (userName) {
          userName.textContent = profile.display_name || user.email;
        }
        if (userAvatar) {
          if (profile.photo_url) {
            userAvatar.src = profile.photo_url;
            userAvatar.style.display = "block";
          } else {
            // Hide avatar if no photo
            userAvatar.style.display = "none";
          }
        }
      } else {
        // Fallback to Firebase user data
        if (userName) {
          userName.textContent = user.displayName || user.email;
        }
        if (userAvatar && user.photoURL) {
          userAvatar.src = user.photoURL;
          userAvatar.style.display = "block";
        } else if (userAvatar) {
          userAvatar.style.display = "none";
        }
      }
    } catch (error) {
      console.error("Error fetching profile:", error);
      // Fallback to Firebase user data
      if (userName) {
        userName.textContent = user.displayName || user.email;
      }
      if (userAvatar && user.photoURL) {
        userAvatar.src = user.photoURL;
        userAvatar.style.display = "block";
      } else if (userAvatar) {
        userAvatar.style.display = "none";
      }
    }
  } else {
    // User is signed out
    if (userInfo) {
      userInfo.style.display = "none";
    }
    if (loginButton) {
      loginButton.style.display = "block";
    }
    if (logoutButton) {
      logoutButton.style.display = "none";
    }
  }
});
