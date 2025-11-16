// Flag Campaign JavaScript

document.addEventListener("DOMContentLoaded", () => {
  const flagButton = document.getElementById("flagButton");
  const campaignId = document.getElementById("campaignId")?.value;

  if (!flagButton || !campaignId) return;

  flagButton.addEventListener("click", async () => {
    const user = firebase.auth().currentUser;

    if (!user) {
      alert("Please log in to report a campaign");
      return;
    }

    // Prompt for reason
    const reason = prompt(
      "Please tell us why you are reporting this campaign:",
      ""
    );

    if (!reason || reason.trim().length === 0) {
      return; // User cancelled or didn't enter reason
    }

    try {
      const idToken = await user.getIdToken();

      const response = await fetch(`/api/flag-campaign/${campaignId}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ reason: reason.trim() }),
      });

      const data = await response.json();

      if (response.ok) {
        alert(
          "✅ Thank you! We have received your report and will review it shortly."
        );
        flagButton.disabled = true;
        flagButton.textContent = "✅ Reported";
        flagButton.style.background = "#6c757d";
        flagButton.style.cursor = "not-allowed";
      } else {
        alert(data.error || "Error reporting campaign");
      }
    } catch (error) {
      console.error("Error:", error);
      alert("Error reporting campaign");
    }
  });

  // Disable button if user already flagged this campaign
  firebase.auth().onAuthStateChanged((user) => {
    if (user) {
      checkIfAlreadyFlagged(user, campaignId);
    }
  });
});

// Check if current user already flagged this campaign
async function checkIfAlreadyFlagged(user, campaignId) {
  try {
    const idToken = await user.getIdToken();
    const response = await fetch(`/api/check-flag/${campaignId}`, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });

    if (response.ok) {
      const data = await response.json();
      const flagButton = document.getElementById("flagButton");

      if (data.hasReported) {
        flagButton.disabled = true;
        flagButton.textContent = "✅ Reported";
        flagButton.style.background = "#6c757d";
        flagButton.style.cursor = "not-allowed";
      }
    }
  } catch (error) {
    console.error("Error checking flag status:", error);
  }
}
