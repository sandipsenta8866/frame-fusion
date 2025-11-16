// Campaign Comments JavaScript - Nested Comments & Replies

document.addEventListener("DOMContentLoaded", () => {
  const commentForm = document.getElementById("commentForm");
  const commentInput = document.getElementById("commentInput");
  const commentsList = document.getElementById("commentsList");
  const campaignId = document.getElementById("campaignId")?.value;

  if (!campaignId || !commentForm) return;

  // Load comments on page load
  loadComments();

  // Submit comment
  commentForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const user = firebase.auth().currentUser;
    if (!user) {
      alert("Please log in to comment");
      return;
    }

    const commentText = commentInput.value.trim();
    if (!commentText) {
      alert("Please enter a comment");
      return;
    }

    try {
      const idToken = await user.getIdToken();
      const parentCommentId = commentForm.dataset.parentCommentId || null;

      const response = await fetch(`/api/campaigns/${campaignId}/comment`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ body: commentText, parentCommentId }),
      });

      const data = await response.json();

      if (response.ok) {
        commentInput.value = "";
        commentInput.placeholder = "Add a comment...";
        delete commentForm.dataset.parentCommentId;
        const replyLabel = document.getElementById("replyLabel");
        if (replyLabel) replyLabel.remove();
        await loadComments();
      } else {
        alert(data.error || "Error posting comment");
      }
    } catch (error) {
      console.error("Error:", error);
      alert("Error posting comment");
    }
  });

  // Load all comments
  async function loadComments() {
    try {
      const response = await fetch(`/api/campaigns/${campaignId}/comments`);

      if (response.ok) {
        const comments = await response.json();
        displayComments(comments);
      }
    } catch (error) {
      console.error("Error loading comments:", error);
    }
  }

  // Display comments with replies
  function displayComments(comments) {
    if (comments.length === 0) {
      commentsList.innerHTML =
        '<p style="color: #999; text-align: center;">No comments yet. Be the first to comment!</p>';
      return;
    }

    let html = "";
    comments.forEach((comment) => {
      html += renderComment(comment, false);
    });

    commentsList.innerHTML = html;

    // Add event listeners to reply buttons
    document.querySelectorAll(".reply-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        const commentId = e.target.dataset.commentId;
        const replying = commentForm.dataset.parentCommentId === commentId;

        if (replying) {
          // Cancel reply
          delete commentForm.dataset.parentCommentId;
          commentInput.placeholder = "Add a comment...";
          const replyLabel = document.getElementById("replyLabel");
          if (replyLabel) replyLabel.remove();
        } else {
          // Start reply
          const commentAuthor = e.target.dataset.author;
          commentForm.dataset.parentCommentId = commentId;
          commentInput.placeholder = `Reply to ${commentAuthor}...`;

          // Add reply label
          let replyLabel = document.getElementById("replyLabel");
          if (replyLabel) replyLabel.remove();

          replyLabel = document.createElement("div");
          replyLabel.id = "replyLabel";
          replyLabel.style.cssText =
            "color: #667eea; font-size: 0.9em; margin-bottom: 10px; display: flex; justify-content: space-between; align-items: center;";
          replyLabel.innerHTML = `Replying to <strong>${escapeHtml(
            commentAuthor
          )}</strong> <button type="button" style="background: none; border: none; color: #667eea; cursor: pointer; text-decoration: underline; font-size: 0.9em;">Cancel</button>`;

          replyLabel.querySelector("button").addEventListener("click", () => {
            delete commentForm.dataset.parentCommentId;
            commentInput.placeholder = "Add a comment...";
            replyLabel.remove();
          });

          commentForm.parentElement.insertBefore(replyLabel, commentForm);
          commentInput.focus();
        }
      });
    });
  }

  // Render a comment with its replies
  function renderComment(comment, isReply = false) {
    const date = new Date(comment.created_at).toLocaleDateString();
    const padding = isReply ? "40px" : "0";
    const borderLeft = isReply ? "2px solid #e2e8f0" : "none";

    let html = `
      <div style="border: 1px solid #e2e8f0; border-radius: 8px; padding: 15px; margin-bottom: 10px; margin-left: ${padding}; border-left: ${borderLeft};">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
          <div style="display: flex; align-items: center; gap: 10px;">
            ${
              comment.photo_url
                ? `<img src="${comment.photo_url}" alt="${comment.display_name}" style="width: 32px; height: 32px; border-radius: 50%; object-fit: cover;" onerror="this.style.display='none'">`
                : ""
            }
            <a href="/profile/${
              comment.username
            }" style="color: #667eea; text-decoration: none; font-weight: 600; cursor: pointer; transition: color 0.2s;" onmouseover="this.style.color='#5568d3'" onmouseout="this.style.color='#667eea'">${escapeHtml(
      comment.display_name
    )}</a>
          </div>
          <span style="color: #999; font-size: 0.85em;">${date}</span>
        </div>
        <p style="margin: 0 0 10px 0; color: #333; line-height: 1.5;">${escapeHtml(
          comment.body
        )}</p>
        <button class="reply-btn" data-comment-id="${
          comment.id
        }" data-author="${escapeHtml(
      comment.display_name
    )}" style="background: none; border: none; color: #667eea; cursor: pointer; font-size: 0.9em; font-weight: 600; padding: 0; transition: color 0.2s;" onmouseover="this.style.color='#5568d3'" onmouseout="this.style.color='#667eea'">Reply</button>
      </div>
    `;

    // Add replies if they exist
    if (comment.replies && comment.replies.length > 0) {
      comment.replies.forEach((reply) => {
        html += renderComment(reply, true);
      });
    }

    return html;
  }

  // Escape HTML to prevent XSS
  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  // Show/hide comment form based on auth state
  firebase.auth().onAuthStateChanged((user) => {
    if (user) {
      commentForm.style.display = "block";
      commentsList.style.display = "block";
    } else {
      commentForm.style.display = "none";
      commentsList.style.display = "block";
    }
  });
});
