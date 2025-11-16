// Profile Page JavaScript - Follow System

let profileUid = null;

document.addEventListener("DOMContentLoaded", () => {
  const followBtn = document.getElementById("followBtn");

  // Extract profile UID from follow button if it exists
  if (followBtn) {
    const onclickAttr = followBtn.getAttribute("onclick");
    const match = onclickAttr.match(/toggleFollow\('([^']+)'/);
    if (match) {
      profileUid = match[1];
    }
  }

  // Wait for Firebase to initialize and user auth state to be ready
  firebase.auth().onAuthStateChanged((user) => {
    if (user && profileUid && followBtn) {
      // User is logged in and we have profile UID, check follow status
      checkFollowStatus(profileUid);
    }
  });
});

// Check if current user is following this profile
async function checkFollowStatus(profileUid) {
  const user = firebase.auth().currentUser;

  if (!user) {
    return; // Not logged in
  }

  try {
    const idToken = await user.getIdToken();

    const response = await fetch(`/api/check-follow/${profileUid}`, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });

    if (response.ok) {
      const data = await response.json();
      const followBtn = document.getElementById("followBtn");
      const followerCountEl = document.getElementById("followerCount");

      if (followBtn) {
        if (data.isFollowing) {
          // User is following - make sure button shows Unfollow
          followBtn.classList.add("unfollow");
          followBtn.textContent = "Unfollow";
        } else {
          // User is not following - make sure button shows Follow
          followBtn.classList.remove("unfollow");
          followBtn.textContent = "Follow";
        }
      }

      // Also update follower count from server
      if (data.followerCount !== undefined && followerCountEl) {
        followerCountEl.textContent = data.followerCount;
      }
    }
  } catch (error) {
    console.error("Error checking follow status:", error);
  }
}

// Toggle follow/unfollow
async function toggleFollow(profileUid, profileName) {
  const user = firebase.auth().currentUser;

  if (!user) {
    alert("Please log in to follow creators");
    return;
  }

  const followBtn = document.getElementById("followBtn");

  const isFollowing = followBtn.classList.contains("unfollow");

  try {
    const idToken = await user.getIdToken();
    const endpoint = isFollowing ? "/api/unfollow" : "/api/follow";

    const response = await fetch(`${endpoint}/${profileUid}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
    });

    const data = await response.json();

    if (response.ok) {
      // After follow/unfollow, refresh the follow status and count from server
      await checkFollowStatus(profileUid);
    } else {
      alert(data.error || "Error updating follow status");
    }
  } catch (error) {
    console.error("Error:", error);
    alert("Error updating follow status");
  }
}
