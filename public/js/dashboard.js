// Dashboard JavaScript - Profile Management

document.addEventListener("DOMContentLoaded", () => {
  const profileForm = document.getElementById("profileForm");
  const emailInput = document.getElementById("email");
  const displayNameInput = document.getElementById("displayName");
  const usernameInput = document.getElementById("username");
  const messageDiv = document.getElementById("message");

  // Campaign elements
  const createCampaignForm = document.getElementById("createCampaignForm");
  const campaignList = document.getElementById("campaignList");
  const campaignMessage = document.getElementById("campaignMessage");
  const frameImageInput = document.getElementById("frameImage");
  const imagePreview = document.getElementById("imagePreview");
  const previewImg = document.getElementById("previewImg");

  // Edit modal elements
  const editCampaignModal = document.getElementById("editCampaignModal");
  const editCampaignForm = document.getElementById("editCampaignForm");
  const editCampaignId = document.getElementById("editCampaignId");
  const editCampaignTitle = document.getElementById("editCampaignTitle");
  const editCampaignDescription = document.getElementById(
    "editCampaignDescription"
  );
  const editFrameImage = document.getElementById("editFrameImage");
  const editImagePreview = document.getElementById("editImagePreview");
  const editPreviewImg = document.getElementById("editPreviewImg");

  // Check if user is authenticated
  firebase.auth().onAuthStateChanged(async (user) => {
    if (!user) {
      // Redirect to home if not authenticated
      window.location.href = "/";
      return;
    }

    // Load user profile
    await loadProfile(user);

    // Load campaigns
    await loadCampaigns(user);
  });

  // Load user profile from server
  async function loadProfile(user) {
    try {
      const idToken = await user.getIdToken();

      const response = await fetch("/api/profile", {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      });

      if (response.ok) {
        const profile = await response.json();
        emailInput.value = profile.email || "";
        displayNameInput.value = profile.display_name || "";
        usernameInput.value = profile.username || "";
      } else {
        showMessage("Error loading profile", "error");
      }
    } catch (error) {
      console.error("Error loading profile:", error);
      showMessage("Error loading profile", "error");
    }
  }

  // Save profile changes
  profileForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const user = firebase.auth().currentUser;
    if (!user) {
      showMessage("Please log in first", "error");
      return;
    }

    const displayName = displayNameInput.value.trim();
    const username = usernameInput.value.trim();

    if (!displayName) {
      showMessage("Display name is required", "error");
      return;
    }

    try {
      const idToken = await user.getIdToken();

      const response = await fetch("/api/profile", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          display_name: displayName,
          username: username || null,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        showMessage("Profile updated successfully!", "success");

        // Trigger profile refresh in navbar
        // Force auth state change listener to run again
        const currentUser = firebase.auth().currentUser;
        if (currentUser) {
          // Get fresh token which triggers onAuthStateChanged
          await currentUser.getIdToken(true);
          // Small delay to ensure auth state observer runs
          setTimeout(() => {
            window.location.reload();
          }, 1000);
        }
      } else {
        showMessage(data.error || "Error updating profile", "error");
      }
    } catch (error) {
      console.error("Error updating profile:", error);
      showMessage("Error updating profile", "error");
    }
  });

  // Show message helper
  function showMessage(text, type) {
    messageDiv.textContent = text;
    messageDiv.className = `message ${type}`;
    messageDiv.style.display = "block";

    setTimeout(() => {
      messageDiv.style.display = "none";
    }, 5000);
  }

  // Show campaign message
  function showCampaignMessage(text, type) {
    campaignMessage.textContent = text;
    campaignMessage.className = `message ${type}`;
    campaignMessage.style.display = "block";

    setTimeout(() => {
      campaignMessage.style.display = "none";
    }, 5000);
  }

  // Make showCampaignMessage accessible globally
  window.showCampaignMessage = showCampaignMessage;

  // Edit campaign functionality
  if (editCampaignForm) {
    editCampaignForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      const user = firebase.auth().currentUser;
      if (!user) {
        showCampaignMessage("Please log in first", "error");
        return;
      }

      const campaignId = editCampaignId.value;
      const title = editCampaignTitle.value.trim();
      const description = editCampaignDescription.value.trim();

      if (!title) {
        showCampaignMessage("Campaign title is required", "error");
        return;
      }

      try {
        const idToken = await user.getIdToken();
        const formData = new FormData();
        formData.append("title", title);
        formData.append("description", description);

        // Only add image if a new one was selected
        if (editFrameImage.files.length > 0) {
          formData.append("frameImage", editFrameImage.files[0]);
        }

        const response = await fetch(`/api/campaigns/${campaignId}`, {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${idToken}`,
          },
          body: formData,
        });

        const data = await response.json();

        if (response.ok) {
          showCampaignMessage("Campaign updated successfully!", "success");

          // If this is a resubmit flow (from rejected campaign), automatically submit for review
          if (editCampaignForm.dataset.isResubmit === "true") {
            const resubmitResponse = await fetch(
              `/api/campaigns/${campaignId}/submit-for-review`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${idToken}`,
                },
              }
            );

            const resubmitData = await resubmitResponse.json();
            if (resubmitResponse.ok) {
              showCampaignMessage(
                "Campaign edited and submitted for review!",
                "success"
              );
            } else {
              showCampaignMessage(
                resubmitData.error || "Error submitting campaign",
                "error"
              );
            }
          }

          closeEditModal();
          await loadCampaigns(user);
        } else {
          showCampaignMessage(data.error || "Error updating campaign", "error");
        }
      } catch (error) {
        console.error("Error updating campaign:", error);
        showCampaignMessage("Error updating campaign", "error");
      }
    });

    // Image preview for edit modal
    editFrameImage.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (event) => {
          editPreviewImg.src = event.target.result;
          editImagePreview.style.display = "block";
        };
        reader.readAsDataURL(file);
      }
    });
  }

  // Close edit modal
  window.closeEditModal = function () {
    editCampaignModal.style.display = "none";
    editCampaignForm.reset();
    editImagePreview.style.display = "none";
    document.body.classList.remove("modal-open");
  };

  // Open edit modal
  window.openEditModal = function (
    campaignId,
    title,
    description,
    imageUrl,
    isResubmit = false
  ) {
    editCampaignId.value = campaignId;
    editCampaignTitle.value = title;
    editCampaignDescription.value = description;
    editPreviewImg.src = imageUrl;
    editImagePreview.style.display = "block";
    editFrameImage.value = ""; // Clear file input
    editCampaignModal.style.display = "flex";
    document.body.classList.add("modal-open");

    // Store isResubmit flag on the form for later use
    editCampaignForm.dataset.isResubmit = isResubmit ? "true" : "false";
  };

  // Close modal when clicking outside of it
  editCampaignModal.addEventListener("click", (e) => {
    if (e.target === editCampaignModal) {
      closeEditModal();
    }
  });

  // Ensure modal is hidden on page load
  editCampaignModal.style.display = "none";

  // Image preview
  if (frameImageInput) {
    frameImageInput.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (event) => {
          previewImg.src = event.target.result;
          imagePreview.style.display = "block";
        };
        reader.readAsDataURL(file);
      }
    });
  }

  // Load campaigns
  async function loadCampaigns(user) {
    try {
      const idToken = await user.getIdToken();

      const response = await fetch("/api/my-campaigns", {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      });

      if (response.ok) {
        const campaigns = await response.json();
        displayCampaigns(campaigns);
      } else {
        campaignList.innerHTML =
          '<p style="color: #999; text-align: center;">Error loading campaigns</p>';
      }
    } catch (error) {
      console.error("Error loading campaigns:", error);
      campaignList.innerHTML =
        '<p style="color: #999; text-align: center;">Error loading campaigns</p>';
    }
  }

  // Display campaigns
  function displayCampaigns(campaigns) {
    if (campaigns.length === 0) {
      campaignList.innerHTML =
        '<p style="color: #999; text-align: center;">No campaigns yet. Create your first one!</p>';
      return;
    }

    let html = '<div style="display: grid; gap: 20px;">';

    campaigns.forEach((campaign) => {
      const campaignUrl = `/${campaign.campaign_slug}/${campaign.public_id}`;

      // Determine status badge
      let statusBadge = "";
      let actionButtons = "";

      if (campaign.review_status === "rejected") {
        statusBadge = `
          <span style="background: #fed7d7; color: #742a2a; padding: 6px 12px; border-radius: 6px; font-size: 0.85em; font-weight: 600;">
            ⚠️ Rejected (${campaign.rejection_count}/5)
          </span>
        `;

        // Show feedback button and edit & resubmit button
        if (campaign.rejection_count < 5) {
          actionButtons = `
            <button onclick="viewFeedback(${campaign.id})" class="btn btn-secondary btn-small">View Feedback</button>
            <button class="btn btn-primary btn-small" style="background: #48bb78; color: white; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer;" data-edit-resubmit-campaign-id="${campaign.id}" data-edit-campaign-title="${campaign.title}" data-edit-campaign-description="${campaign.description}" data-edit-campaign-image="${campaign.frame_image_url}">Edit & Resubmit</button>
          `;
        } else {
          actionButtons = `
            <button onclick="viewFeedback(${campaign.id})" class="btn btn-secondary btn-small">View Feedback</button>
            <button disabled class="btn btn-small" style="background: #ccc; color: #666; padding: 8px 16px; border-radius: 6px; cursor: not-allowed;">Max Rejections</button>
          `;
        }
      } else if (campaign.review_status === "pending") {
        statusBadge = `
          <span style="background: #fef3c7; color: #92400e; padding: 6px 12px; border-radius: 6px; font-size: 0.85em; font-weight: 600;">
            ⏳ Under Review
          </span>
        `;
        actionButtons = `
          <button class="btn btn-secondary btn-small" data-edit-campaign-id="${campaign.id}" data-edit-campaign-title="${campaign.title}" data-edit-campaign-description="${campaign.description}" data-edit-campaign-image="${campaign.frame_image_url}">Edit</button>
          <button disabled class="btn btn-small" style="background: #ccc; color: #666; padding: 8px 16px; border-radius: 6px; cursor: not-allowed;">Cannot Submit (Under Review)</button>
        `;
      } else if (campaign.review_status === "approved") {
        statusBadge = `
          <span style="background: #c6f6d5; color: #22543d; padding: 6px 12px; border-radius: 6px; font-size: 0.85em; font-weight: 600;">
            ✅ Approved
          </span>
        `;
        actionButtons = `
          <button class="btn btn-secondary btn-small" data-edit-campaign-id="${campaign.id}" data-edit-campaign-title="${campaign.title}" data-edit-campaign-description="${campaign.description}" data-edit-campaign-image="${campaign.frame_image_url}">Edit</button>
          <button onclick="deleteCampaign(${campaign.id})" class="btn btn-reset btn-small">Delete</button>
        `;
      }

      html += `
        <div style="border: 2px solid #e2e8f0; border-radius: 8px; padding: 15px; display: flex; gap: 15px; align-items: flex-start;">
          <img src="${campaign.frame_image_url}" alt="${
        campaign.title
      }" style="width: 80px; height: 80px; object-fit: cover; border-radius: 8px; border: 2px solid #e2e8f0; flex-shrink: 0;" />
          <div style="flex: 1;">
            <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 5px;">
              <h4 style="margin: 0; color: #333;">${campaign.title}</h4>
              ${statusBadge}
            </div>
            <p style="margin: 0 0 10px 0; color: #666; font-size: 0.9em;">${
              campaign.description || "No description"
            }</p>
            <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
              <a href="${campaignUrl}" target="_blank" style="color: #667eea; text-decoration: none; font-size: 0.9em;">View Campaign →</a>
              <span style="color: #999; font-size: 0.85em;">Downloads: ${
                campaign.download_count || 0
              }</span>
            </div>
          </div>
          <div style="display: flex; gap: 10px; flex-shrink: 0;">
            ${actionButtons}
          </div>
        </div>
      `;
    });

    html += "</div>";
    campaignList.innerHTML = html;

    // Add event listeners for edit buttons
    const editButtons = campaignList.querySelectorAll(
      "[data-edit-campaign-id]"
    );
    editButtons.forEach((button) => {
      button.addEventListener("click", (e) => {
        e.preventDefault();
        const campaignId = button.getAttribute("data-edit-campaign-id");
        const title = button.getAttribute("data-edit-campaign-title");
        const description = button.getAttribute(
          "data-edit-campaign-description"
        );
        const imageUrl = button.getAttribute("data-edit-campaign-image");
        window.openEditModal(campaignId, title, description, imageUrl, false);
      });
    });

    // Add event listeners for edit & resubmit buttons
    const editResubmitButtons = campaignList.querySelectorAll(
      "[data-edit-resubmit-campaign-id]"
    );
    editResubmitButtons.forEach((button) => {
      button.addEventListener("click", (e) => {
        e.preventDefault();
        const campaignId = button.getAttribute(
          "data-edit-resubmit-campaign-id"
        );
        const title = button.getAttribute("data-edit-campaign-title");
        const description = button.getAttribute(
          "data-edit-campaign-description"
        );
        const imageUrl = button.getAttribute("data-edit-campaign-image");
        window.openEditModal(campaignId, title, description, imageUrl, true);
      });
    });
  }

  // Create campaign
  if (createCampaignForm) {
    createCampaignForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      const user = firebase.auth().currentUser;
      if (!user) {
        showCampaignMessage("Please log in first", "error");
        return;
      }

      const formData = new FormData(createCampaignForm);

      try {
        const idToken = await user.getIdToken();

        const response = await fetch("/api/campaigns", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${idToken}`,
          },
          body: formData,
        });

        const data = await response.json();

        if (response.ok) {
          showCampaignMessage("Campaign created successfully!", "success");
          createCampaignForm.reset();
          imagePreview.style.display = "none";
          // Reload campaigns
          await loadCampaigns(user);
        } else {
          showCampaignMessage(data.error || "Error creating campaign", "error");
        }
      } catch (error) {
        console.error("Error creating campaign:", error);
        showCampaignMessage("Error creating campaign", "error");
      }
    });
  }

  // Delete campaign
  window.deleteCampaign = async function (campaignId) {
    if (
      !confirm(
        "Are you sure you want to delete this campaign? This action cannot be undone."
      )
    ) {
      return;
    }

    const user = firebase.auth().currentUser;
    if (!user) {
      showCampaignMessage("Please log in first", "error");
      return;
    }

    try {
      const idToken = await user.getIdToken();

      const response = await fetch(`/api/campaigns/${campaignId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      });

      const data = await response.json();

      if (response.ok) {
        showCampaignMessage("Campaign deleted successfully!", "success");
        await loadCampaigns(user);
      } else {
        showCampaignMessage(data.error || "Error deleting campaign", "error");
      }
    } catch (error) {
      console.error("Error deleting campaign:", error);
      showCampaignMessage("Error deleting campaign", "error");
    }
  };

  // Edit campaign (open modal)
  window.editCampaign = function (campaignId, title, description, imageUrl) {
    window.openEditModal(campaignId, title, description, imageUrl);
  };

  // View feedback from admin rejection
  window.viewFeedback = async function (campaignId) {
    try {
      const user = firebase.auth().currentUser;
      if (!user) {
        alert("Please log in first");
        return;
      }

      const idToken = await user.getIdToken();

      const response = await fetch(`/api/campaigns/${campaignId}/reviews`, {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      });

      if (response.ok) {
        const reviews = await response.json();

        // Find the most recent rejection with feedback
        const rejectionWithFeedback = reviews.find(
          (r) => r.action === "rejected" && r.feedback
        );

        if (rejectionWithFeedback) {
          alert(
            `Admin Feedback:

${rejectionWithFeedback.feedback}

Please make the necessary changes and resubmit your campaign for review.`
          );
        } else {
          alert("No detailed feedback available yet. Please try again later.");
        }
      } else {
        alert("Error loading feedback");
      }
    } catch (error) {
      console.error("Error:", error);
      alert("Error loading feedback");
    }
  };

  // Submit campaign for review
  window.submitForReview = async function (campaignId) {
    if (
      !confirm("Are you sure you want to resubmit this campaign for review?")
    ) {
      return;
    }

    try {
      const user = firebase.auth().currentUser;
      if (!user) {
        showCampaignMessage("Please log in first", "error");
        return;
      }

      const idToken = await user.getIdToken();

      const response = await fetch(
        `/api/campaigns/${campaignId}/submit-for-review`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${idToken}`,
          },
        }
      );

      const data = await response.json();

      if (response.ok) {
        showCampaignMessage(
          "✅ Campaign submitted for review! Please wait for admin approval.",
          "success"
        );
        await loadCampaigns(user);
      } else {
        showCampaignMessage(data.error || "Error submitting campaign", "error");
      }
    } catch (error) {
      console.error("Error:", error);
      showCampaignMessage("Error submitting campaign", "error");
    }
  };
});
