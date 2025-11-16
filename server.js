const express = require("express");
const path = require("path");
const { db, initializeDatabase } = require("./database");
const admin = require("firebase-admin");
const multer = require("multer");
const fs = require("fs");
const bcrypt = require("bcrypt");
const session = require("express-session");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.static("public"));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(
  session({
    secret: process.env.SESSION_SECRET || "frame-fusion-secret-key",
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === "production", // Use HTTPS in production
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
    },
  })
);
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// Trust proxy for production (important for Render)
if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

// Initialize Firebase Admin (will be configured when service account is provided)
let firebaseInitialized = false;
try {
  const serviceAccount = require(process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
    "./firebase-service-account.json");
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
  firebaseInitialized = true;
  console.log("Firebase Admin initialized");
} catch (error) {
  console.log(
    "Firebase Admin not initialized - service account file not found"
  );
  console.log(
    "Auth features will be disabled until you add firebase-service-account.json"
  );
}

// Authentication Middleware
const authMiddleware = async (req, res, next) => {
  if (!firebaseInitialized) {
    return res
      .status(503)
      .json({ error: "Authentication service not available" });
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(403).json({ error: "Unauthorized" });
  }

  const idToken = authHeader.split("Bearer ")[1];

  try {
    const decodedToken = await admin.auth().verifyIdToken(idToken);
    req.user = {
      uid: decodedToken.uid,
      email: decodedToken.email,
      name: decodedToken.name,
      picture: decodedToken.picture,
    };
    next();
  } catch (error) {
    console.error("Error verifying token:", error);
    res.status(403).json({ error: "Invalid token" });
  }
};

// Configure Multer for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadDir = "public/uploads/frames";
    // Create directory if it doesn't exist
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    // Generate unique filename
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, "frame-" + uniqueSuffix + path.extname(file.originalname));
  },
});

const fileFilter = (req, file, cb) => {
  // Accept images
  if (
    file.mimetype === "image/png" ||
    file.mimetype === "image/jpeg" ||
    file.mimetype === "image/jpg"
  ) {
    cb(null, true);
  } else {
    cb(new Error("Only PNG and JPG images are allowed"), false);
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
});

// Helper function to generate slug
function generateSlug(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// Helper function to generate unique public ID
function generatePublicId() {
  return Math.random().toString(36).substring(2, 9);
}

// Routes
app.get("/", (req, res) => {
  res.render("home");
});

// API Routes

// Login endpoint
app.post("/api/login", async (req, res) => {
  if (!firebaseInitialized) {
    return res
      .status(503)
      .json({ error: "Authentication service not available" });
  }

  const { idToken } = req.body;

  try {
    const decodedToken = await admin.auth().verifyIdToken(idToken);
    const { uid, email, name, picture } = decodedToken;

    // Check if user already exists
    db.get(
      "SELECT * FROM users WHERE firebase_uid = ?",
      [uid],
      (err, existingUser) => {
        if (err) {
          console.error("Database error:", err);
          return res.status(500).json({ error: "Database error" });
        }

        if (existingUser) {
          // User exists - only update email and photo, NOT display_name
          const updateQuery = `
          UPDATE users 
          SET email = ?, photo_url = ?
          WHERE firebase_uid = ?
        `;

          db.run(updateQuery, [email, picture, uid], (err) => {
            if (err) {
              console.error("Database error:", err);
              return res.status(500).json({ error: "Database error" });
            }
            res.json({ success: true, user: { uid, email, name } });
          });
        } else {
          // New user - insert with Google name as initial display_name
          const insertQuery = `
          INSERT INTO users (firebase_uid, email, display_name, photo_url)
          VALUES (?, ?, ?, ?)
        `;

          db.run(insertQuery, [uid, email, name || email, picture], (err) => {
            if (err) {
              console.error("Database error:", err);
              return res.status(500).json({ error: "Database error" });
            }
            res.json({ success: true, user: { uid, email, name } });
          });
        }
      }
    );
  } catch (error) {
    console.error("Error verifying token:", error);
    res.status(403).json({ error: "Invalid token" });
  }
});

// Get user profile
app.get("/api/profile", authMiddleware, (req, res) => {
  const query = "SELECT * FROM users WHERE firebase_uid = ?";

  db.get(query, [req.user.uid], (err, user) => {
    if (err) {
      return res.status(500).json({ error: "Database error" });
    }
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }
    res.json(user);
  });
});

// Update user profile
app.put("/api/profile", authMiddleware, (req, res) => {
  const { display_name, username } = req.body;

  // Validate inputs
  if (!display_name || display_name.trim().length === 0) {
    return res.status(400).json({ error: "Display name is required" });
  }

  const query = `
    UPDATE users 
    SET display_name = ?, username = ?
    WHERE firebase_uid = ?
  `;

  db.run(query, [display_name, username || null, req.user.uid], function (err) {
    if (err) {
      if (err.message.includes("UNIQUE constraint failed")) {
        return res.status(400).json({ error: "Username already taken" });
      }
      return res.status(500).json({ error: "Database error" });
    }
    res.json({ success: true, message: "Profile updated successfully" });
  });
});

// Dashboard page
app.get("/dashboard", (req, res) => {
  res.render("dashboard");
});

// Follow a user
app.post("/api/follow/:userId", authMiddleware, (req, res) => {
  const { userId } = req.params;
  const followerUid = req.user.uid;

  if (userId === followerUid) {
    return res.status(400).json({ error: "Cannot follow yourself" });
  }

  const query = `
    INSERT OR IGNORE INTO follows (follower_uid, following_uid)
    VALUES (?, ?)
  `;

  db.run(query, [followerUid, userId], function (err) {
    if (err) {
      console.error("Database error:", err);
      return res.status(500).json({ error: "Failed to follow user" });
    }
    res.json({ success: true, message: "Followed successfully" });
  });
});

// Check if current user is following a user
app.get("/api/check-follow/:userId", authMiddleware, (req, res) => {
  const { userId } = req.params;
  const followerUid = req.user.uid;

  const query = `SELECT * FROM follows WHERE follower_uid = ? AND following_uid = ?`;

  db.get(query, [followerUid, userId], (err, result) => {
    if (err) {
      console.error("Database error:", err);
      return res.status(500).json({ error: "Failed to check follow status" });
    }

    // Also get the current follower count for this user
    const countQuery = `SELECT COUNT(*) as count FROM follows WHERE following_uid = ?`;

    db.get(countQuery, [userId], (err, countResult) => {
      if (err) {
        console.error("Database error:", err);
        return res.status(500).json({ error: "Failed to check follow status" });
      }

      res.json({
        isFollowing: !!result,
        followerCount: countResult ? countResult.count : 0,
      });
    });
  });
});

// Unfollow a user
app.post("/api/unfollow/:userId", authMiddleware, (req, res) => {
  const { userId } = req.params;
  const followerUid = req.user.uid;

  const query = `DELETE FROM follows WHERE follower_uid = ? AND following_uid = ?`;

  db.run(query, [followerUid, userId], function (err) {
    if (err) {
      console.error("Database error:", err);
      return res.status(500).json({ error: "Failed to unfollow user" });
    }
    res.json({ success: true, message: "Unfollowed successfully" });
  });
});

// Comment on campaign
app.post("/api/campaigns/:campaignId/comment", authMiddleware, (req, res) => {
  const { campaignId } = req.params;
  const { body, parentCommentId } = req.body;
  const authorUid = req.user.uid;

  if (!body || body.trim().length === 0) {
    return res.status(400).json({ error: "Comment cannot be empty" });
  }

  const query = `
    INSERT INTO comments (campaign_id, author_uid, body, parent_comment_id)
    VALUES (?, ?, ?, ?)
  `;

  db.run(
    query,
    [campaignId, authorUid, body.trim(), parentCommentId || null],
    function (err) {
      if (err) {
        console.error("Database error:", err);
        return res.status(500).json({ error: "Failed to post comment" });
      }
      res.json({
        success: true,
        message: "Comment posted successfully",
        commentId: this.lastID,
      });
    }
  );
});

// Get campaign comments (with nested replies)
app.get("/api/campaigns/:campaignId/comments", (req, res) => {
  const { campaignId } = req.params;

  const query = `
    SELECT c.id, c.body, c.created_at, c.parent_comment_id, u.display_name, u.username, u.photo_url, u.firebase_uid
    FROM comments c
    JOIN users u ON c.author_uid = u.firebase_uid
    WHERE c.campaign_id = ?
    ORDER BY c.created_at DESC
  `;

  db.all(query, [campaignId], (err, comments) => {
    if (err) {
      console.error("Database error:", err);
      return res.status(500).json({ error: "Failed to fetch comments" });
    }

    // Organize comments into parent-child structure
    const commentMap = {};
    const topLevelComments = [];

    comments.forEach((comment) => {
      comment.replies = [];
      commentMap[comment.id] = comment;
    });

    comments.forEach((comment) => {
      if (comment.parent_comment_id) {
        // It's a reply
        if (commentMap[comment.parent_comment_id]) {
          commentMap[comment.parent_comment_id].replies.push(comment);
        }
      } else {
        // It's a top-level comment
        topLevelComments.push(comment);
      }
    });

    res.json(topLevelComments);
  });
});

// Public profile route (MUST come BEFORE /:slug/:id route)
app.get("/profile/:username", (req, res) => {
  const { username } = req.params;

  // Find user by username
  db.get("SELECT * FROM users WHERE username = ?", [username], (err, user) => {
    if (err || !user) {
      return res.status(404).send("User not found");
    }

    // Get user's public campaigns (only approved ones)
    db.all(
      'SELECT * FROM campaigns WHERE creator_uid = ? AND status = "public" AND review_status = "approved" ORDER BY created_at DESC',
      [user.firebase_uid],
      (err, campaigns) => {
        if (err) {
          console.error("Database error:", err);
          return res.status(500).send("Server error");
        }

        // Count followers
        db.get(
          "SELECT COUNT(*) as count FROM follows WHERE following_uid = ?",
          [user.firebase_uid],
          (err, followerResult) => {
            const followerCount = err ? 0 : followerResult.count;

            // Count following
            db.get(
              "SELECT COUNT(*) as count FROM follows WHERE follower_uid = ?",
              [user.firebase_uid],
              (err, followingResult) => {
                const followingCount = err ? 0 : followingResult.count;

                // Get current user's follow status
                const currentUser = null; // Not logged in by default
                const isOwnProfile = false;
                const isFollowing = false;

                res.render("profile", {
                  userName: user.display_name || user.email,
                  profileUid: user.firebase_uid,
                  profilePhoto: user.photo_url,
                  campaigns: campaigns,
                  followerCount: followerCount,
                  followingCount: followingCount,
                  isOwnProfile: isOwnProfile,
                  isFollowing: isFollowing,
                });
              }
            );
          }
        );
      }
    );
  });
});

// Campaign CRUD APIs

// Create new campaign
app.post(
  "/api/campaigns",
  authMiddleware,
  upload.single("frameImage"),
  (req, res) => {
    const { title, description } = req.body;

    if (!title || !req.file) {
      return res
        .status(400)
        .json({ error: "Title and frame image are required" });
    }

    const slug = generateSlug(title);
    const publicId = generatePublicId();
    // Fix path: remove 'public/' prefix since express.static serves from public
    const frameUrl = req.file.path.replace(/\\/g, "/").replace("public/", "/");

    const query = `
    INSERT INTO campaigns (creator_uid, title, description, frame_image_url, campaign_slug, public_id, status)
    VALUES (?, ?, ?, ?, ?, ?, 'public')
  `;

    db.run(
      query,
      [req.user.uid, title, description || "", frameUrl, slug, publicId],
      function (err) {
        if (err) {
          console.error("Database error:", err);
          // Delete uploaded file if database insert fails
          fs.unlinkSync(req.file.path);
          return res.status(500).json({ error: "Failed to create campaign" });
        }

        res.json({
          success: true,
          campaign: {
            id: this.lastID,
            title,
            description,
            slug,
            publicId,
            url: `/${slug}/${publicId}`,
          },
        });
      }
    );
  }
);

// Get all campaigns for current user
app.get("/api/my-campaigns", authMiddleware, (req, res) => {
  const query =
    "SELECT * FROM campaigns WHERE creator_uid = ? ORDER BY created_at DESC";

  db.all(query, [req.user.uid], (err, campaigns) => {
    if (err) {
      console.error("Database error:", err);
      return res.status(500).json({ error: "Failed to fetch campaigns" });
    }
    res.json(campaigns);
  });
});

// Get campaign review feedback and history
app.get("/api/campaigns/:campaignId/reviews", authMiddleware, (req, res) => {
  const { campaignId } = req.params;

  // First verify the campaign belongs to the current user
  db.get(
    "SELECT creator_uid FROM campaigns WHERE id = ?",
    [campaignId],
    (err, campaign) => {
      if (err || !campaign) {
        return res.status(404).json({ error: "Campaign not found" });
      }

      if (campaign.creator_uid !== req.user.uid) {
        return res.status(403).json({ error: "Unauthorized" });
      }

      // Get review history
      db.all(
        "SELECT * FROM campaign_reviews WHERE campaign_id = ? ORDER BY created_at DESC",
        [campaignId],
        (err, reviews) => {
          if (err) {
            console.error("Database error:", err);
            return res.status(500).json({ error: "Failed to fetch reviews" });
          }
          res.json(reviews);
        }
      );
    }
  );
});

// Submit campaign for review (creator can resubmit rejected campaigns)
app.post(
  "/api/campaigns/:campaignId/submit-for-review",
  authMiddleware,
  (req, res) => {
    const { campaignId } = req.params;

    // Verify campaign belongs to user
    db.get(
      "SELECT * FROM campaigns WHERE id = ?",
      [campaignId],
      (err, campaign) => {
        if (err || !campaign) {
          return res.status(404).json({ error: "Campaign not found" });
        }

        if (campaign.creator_uid !== req.user.uid) {
          return res.status(403).json({ error: "Unauthorized" });
        }

        // Check if campaign has been rejected 5 times
        if (campaign.rejection_count >= 5) {
          return res.status(400).json({
            error:
              "Campaign has been rejected 5 times and cannot be resubmitted",
          });
        }

        // Update campaign review_status to 'pending'
        db.run(
          "UPDATE campaigns SET review_status = 'pending' WHERE id = ?",
          [campaignId],
          (err) => {
            if (err) {
              console.error("Database error:", err);
              return res
                .status(500)
                .json({ error: "Failed to submit campaign for review" });
            }
            res.json({
              success: true,
              message: "Campaign submitted for review",
            });
          }
        );
      }
    );
  }
);

// Update campaign
app.put(
  "/api/campaigns/:id",
  authMiddleware,
  upload.single("frameImage"),
  (req, res) => {
    const campaignId = req.params.id;
    const { title, description } = req.body;

    // First, check if campaign belongs to user
    db.get(
      "SELECT * FROM campaigns WHERE id = ?",
      [campaignId],
      (err, campaign) => {
        if (err || !campaign) {
          return res.status(404).json({ error: "Campaign not found" });
        }

        if (campaign.creator_uid !== req.user.uid) {
          return res.status(403).json({ error: "Unauthorized" });
        }

        let query, params;

        if (req.file) {
          // New file uploaded, update image only (keep slug and public_id unchanged)
          const frameUrl = req.file.path
            .replace(/\\/g, "/")
            .replace("public/", "/");

          query = `
        UPDATE campaigns
        SET title = ?, description = ?, frame_image_url = ?
        WHERE id = ?
      `;
          params = [
            title || campaign.title,
            description || campaign.description,
            frameUrl,
            campaignId,
          ];

          // Delete old file (add 'public' prefix)
          const oldFilePath = "public" + campaign.frame_image_url;
          if (fs.existsSync(oldFilePath)) {
            fs.unlinkSync(oldFilePath);
          }
        } else {
          // No new file, just update text fields (keep slug and public_id unchanged)
          query = `
        UPDATE campaigns
        SET title = ?, description = ?
        WHERE id = ?
      `;
          params = [
            title || campaign.title,
            description || campaign.description,
            campaignId,
          ];
        }

        db.run(query, params, (err) => {
          if (err) {
            console.error("Database error:", err);
            return res.status(500).json({ error: "Failed to update campaign" });
          }
          res.json({ success: true, message: "Campaign updated successfully" });
        });
      }
    );
  }
);

// Delete campaign
app.delete("/api/campaigns/:id", authMiddleware, (req, res) => {
  const campaignId = req.params.id;

  // First, get campaign to verify ownership and get file path
  db.get(
    "SELECT * FROM campaigns WHERE id = ?",
    [campaignId],
    (err, campaign) => {
      if (err || !campaign) {
        return res.status(404).json({ error: "Campaign not found" });
      }

      if (campaign.creator_uid !== req.user.uid) {
        return res.status(403).json({ error: "Unauthorized" });
      }

      // Delete from database
      db.run("DELETE FROM campaigns WHERE id = ?", [campaignId], (err) => {
        if (err) {
          console.error("Database error:", err);
          return res.status(500).json({ error: "Failed to delete campaign" });
        }

        // Delete file (add 'public' prefix)
        const filePath = "public" + campaign.frame_image_url;
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }

        res.json({ success: true, message: "Campaign deleted successfully" });
      });
    }
  );
});

// Flag Campaign APIs

// Flag a campaign for moderation
app.post("/api/flag-campaign/:campaignId", authMiddleware, (req, res) => {
  const { campaignId } = req.params;
  const { reason } = req.body;
  const flaggedByUid = req.user.uid;

  if (!reason || reason.trim().length === 0) {
    return res.status(400).json({ error: "Reason is required" });
  }

  // Check if campaign exists
  db.get(
    "SELECT * FROM campaigns WHERE id = ?",
    [campaignId],
    (err, campaign) => {
      if (err || !campaign) {
        return res.status(404).json({ error: "Campaign not found" });
      }

      // Check if user already flagged this campaign
      db.get(
        "SELECT * FROM flagged_campaigns WHERE campaign_id = ? AND flagged_by = ?",
        [campaignId, flaggedByUid],
        (err, existingFlag) => {
          if (err) {
            console.error("Database error:", err);
            return res.status(500).json({ error: "Database error" });
          }

          if (existingFlag) {
            return res
              .status(400)
              .json({ error: "You have already reported this campaign" });
          }

          // Insert flag
          const query = `
          INSERT INTO flagged_campaigns (campaign_id, reason, flagged_by, status)
          VALUES (?, ?, ?, 'pending')
        `;

          db.run(
            query,
            [campaignId, reason.trim(), flaggedByUid],
            function (err) {
              if (err) {
                console.error("Database error:", err);
                return res
                  .status(500)
                  .json({ error: "Failed to flag campaign" });
              }
              res.json({
                success: true,
                message: "Campaign flagged successfully",
              });
            }
          );
        }
      );
    }
  );
});

// Check if user already flagged a campaign
app.get("/api/check-flag/:campaignId", authMiddleware, (req, res) => {
  const { campaignId } = req.params;
  const userUid = req.user.uid;

  db.get(
    "SELECT * FROM flagged_campaigns WHERE campaign_id = ? AND flagged_by = ?",
    [campaignId, userUid],
    (err, result) => {
      if (err) {
        console.error("Database error:", err);
        return res.status(500).json({ error: "Failed to check flag status" });
      }
      res.json({ hasReported: !!result });
    }
  );
});

// Admin Middleware - MUST be defined before API endpoints that use it
const adminMiddleware = (req, res, next) => {
  if (!req.session || !req.session.admin) {
    return res.redirect("/admin/login");
  }
  next();
};

// Admin Moderation APIs

// Process moderation decision on flagged campaign
app.post("/api/admin/moderate-flag/:flagId", adminMiddleware, (req, res) => {
  const { flagId } = req.params;
  const { action, feedback } = req.body;
  const adminEmail = req.session.admin.email;

  if (!["approve", "reject"].includes(action)) {
    return res.status(400).json({ error: "Invalid action" });
  }

  // Get the flag details
  db.get(
    "SELECT * FROM flagged_campaigns WHERE id = ?",
    [flagId],
    (err, flag) => {
      if (err || !flag) {
        return res.status(404).json({ error: "Flag not found" });
      }

      if (action === "approve") {
        // Update campaign review_status to 'approved'
        db.run(
          "UPDATE campaigns SET review_status = 'approved', rejection_count = 0 WHERE id = ?",
          [flag.campaign_id],
          (err) => {
            if (err) {
              console.error("Database error:", err);
              return res
                .status(500)
                .json({ error: "Failed to approve campaign" });
            }

            // Update flag status
            db.run(
              "UPDATE flagged_campaigns SET status = 'approved', moderated_by = ?, moderated_at = CURRENT_TIMESTAMP WHERE id = ?",
              [adminEmail, flagId],
              (err) => {
                if (err) {
                  console.error("Database error:", err);
                  return res
                    .status(500)
                    .json({ error: "Failed to update flag status" });
                }

                // Record review
                db.run(
                  "INSERT INTO campaign_reviews (campaign_id, admin_email, action, feedback) VALUES (?, ?, ?, ?)",
                  [flag.campaign_id, adminEmail, "approved", feedback || null],
                  (err) => {
                    if (err) console.error("Database error:", err);
                    res.json({
                      success: true,
                      message: "Campaign has been approved",
                    });
                  }
                );
              }
            );
          }
        );
      } else if (action === "reject") {
        // Get current rejection count
        db.get(
          "SELECT rejection_count FROM campaigns WHERE id = ?",
          [flag.campaign_id],
          (err, campaign) => {
            if (err || !campaign) {
              return res.status(404).json({ error: "Campaign not found" });
            }

            const newRejectionCount = (campaign.rejection_count || 0) + 1;
            const willBeDeleted = newRejectionCount >= 5;

            if (willBeDeleted) {
              // Delete campaign permanently
              db.run(
                "DELETE FROM campaigns WHERE id = ?",
                [flag.campaign_id],
                (err) => {
                  if (err) {
                    console.error("Database error:", err);
                    return res
                      .status(500)
                      .json({ error: "Failed to delete campaign" });
                  }

                  // Update flag status
                  db.run(
                    "UPDATE flagged_campaigns SET status = 'rejected', moderated_by = ?, moderated_at = CURRENT_TIMESTAMP WHERE id = ?",
                    [adminEmail, flagId],
                    (err) => {
                      if (err) console.error("Database error:", err);

                      // Record review
                      db.run(
                        "INSERT INTO campaign_reviews (campaign_id, admin_email, action, feedback) VALUES (?, ?, ?, ?)",
                        [
                          flag.campaign_id,
                          adminEmail,
                          "rejected",
                          feedback || null,
                        ],
                        (err) => {
                          if (err) console.error("Database error:", err);
                          res.json({
                            success: true,
                            message:
                              "Campaign rejected and deleted permanently (5 rejections limit reached)",
                          });
                        }
                      );
                    }
                  );
                }
              );
            } else {
              // Just mark as rejected and update count
              db.run(
                "UPDATE campaigns SET review_status = 'rejected', rejection_count = ? WHERE id = ?",
                [newRejectionCount, flag.campaign_id],
                (err) => {
                  if (err) {
                    console.error("Database error:", err);
                    return res
                      .status(500)
                      .json({ error: "Failed to reject campaign" });
                  }

                  // Update flag status
                  db.run(
                    "UPDATE flagged_campaigns SET status = 'rejected', moderated_by = ?, moderated_at = CURRENT_TIMESTAMP WHERE id = ?",
                    [adminEmail, flagId],
                    (err) => {
                      if (err) {
                        console.error("Database error:", err);
                        return res
                          .status(500)
                          .json({ error: "Failed to update flag status" });
                      }

                      // Record review
                      db.run(
                        "INSERT INTO campaign_reviews (campaign_id, admin_email, action, feedback) VALUES (?, ?, ?, ?)",
                        [
                          flag.campaign_id,
                          adminEmail,
                          "rejected",
                          feedback || null,
                        ],
                        (err) => {
                          if (err) console.error("Database error:", err);
                          res.json({
                            success: true,
                            message: `Campaign rejected (${newRejectionCount}/5 rejections)`,
                          });
                        }
                      );
                    }
                  );
                }
              );
            }
          }
        );
      }
    }
  );
});

// Approve campaign re-review request (admin endpoint)
app.post(
  "/api/campaigns/:campaignId/approve-review",
  adminMiddleware,
  (req, res) => {
    const { campaignId } = req.params;
    const adminEmail = req.session.admin.email;

    // Verify campaign exists
    db.get(
      "SELECT * FROM campaigns WHERE id = ?",
      [campaignId],
      (err, campaign) => {
        if (err || !campaign) {
          return res.status(404).json({ error: "Campaign not found" });
        }

        // Update campaign review_status to 'approved'
        db.run(
          "UPDATE campaigns SET review_status = 'approved', rejection_count = 0 WHERE id = ?",
          [campaignId],
          (err) => {
            if (err) {
              console.error("Database error:", err);
              return res
                .status(500)
                .json({ error: "Failed to approve campaign" });
            }

            // Record review
            db.run(
              "INSERT INTO campaign_reviews (campaign_id, admin_email, action, feedback) VALUES (?, ?, ?, ?)",
              [campaignId, adminEmail, "approved", null],
              (err) => {
                if (err) console.error("Database error:", err);
                res.json({
                  success: true,
                  message: "Campaign has been approved",
                });
              }
            );
          }
        );
      }
    );
  }
);

// Reject campaign re-review request (admin endpoint)
app.post(
  "/api/campaigns/:campaignId/reject-review",
  adminMiddleware,
  (req, res) => {
    const { campaignId } = req.params;
    const { feedback } = req.body;
    const adminEmail = req.session.admin.email;

    // Verify campaign exists
    db.get(
      "SELECT rejection_count FROM campaigns WHERE id = ?",
      [campaignId],
      (err, campaign) => {
        if (err || !campaign) {
          return res.status(404).json({ error: "Campaign not found" });
        }

        const newRejectionCount = (campaign.rejection_count || 0) + 1;
        const willBeDeleted = newRejectionCount >= 5;

        if (willBeDeleted) {
          // Delete campaign permanently
          db.run("DELETE FROM campaigns WHERE id = ?", [campaignId], (err) => {
            if (err) {
              console.error("Database error:", err);
              return res
                .status(500)
                .json({ error: "Failed to delete campaign" });
            }

            // Record review
            db.run(
              "INSERT INTO campaign_reviews (campaign_id, admin_email, action, feedback) VALUES (?, ?, ?, ?)",
              [campaignId, adminEmail, "rejected", feedback || null],
              (err) => {
                if (err) console.error("Database error:", err);
                res.json({
                  success: true,
                  message:
                    "Campaign rejected and deleted permanently (5 rejections limit reached)",
                });
              }
            );
          });
        } else {
          // Just mark as rejected and update count
          db.run(
            "UPDATE campaigns SET review_status = 'rejected', rejection_count = ? WHERE id = ?",
            [newRejectionCount, campaignId],
            (err) => {
              if (err) {
                console.error("Database error:", err);
                return res
                  .status(500)
                  .json({ error: "Failed to reject campaign" });
              }

              // Record review
              db.run(
                "INSERT INTO campaign_reviews (campaign_id, admin_email, action, feedback) VALUES (?, ?, ?, ?)",
                [campaignId, adminEmail, "rejected", feedback || null],
                (err) => {
                  if (err) console.error("Database error:", err);
                  res.json({
                    success: true,
                    message: `Campaign rejected (${newRejectionCount}/5 rejections)`,
                  });
                }
              );
            }
          );
        }
      }
    );
  }
);

// Admin Routes - MUST come BEFORE dynamic campaign route

// Admin login page
app.get("/admin/login", (req, res) => {
  if (req.session && req.session.admin) {
    return res.redirect("/admin/dashboard");
  }
  res.render("admin-login", { error: null });
});

// Admin login POST
app.post("/admin/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.render("admin-login", { error: "Email and password required" });
  }

  try {
    db.get(
      "SELECT * FROM admins WHERE email = ? AND is_active = 1",
      [email],
      async (err, admin_user) => {
        if (err) {
          console.error("Database error:", err);
          return res.render("admin-login", { error: "Server error" });
        }

        if (!admin_user) {
          return res.render("admin-login", {
            error: "Invalid email or password",
          });
        }

        // Check password
        const passwordMatch = await bcrypt.compare(
          password,
          admin_user.password_hash
        );

        if (!passwordMatch) {
          return res.render("admin-login", {
            error: "Invalid email or password",
          });
        }

        // Set session
        req.session.admin = {
          id: admin_user.id,
          email: admin_user.email,
          display_name: admin_user.display_name,
          role: admin_user.role,
        };

        res.redirect("/admin/dashboard");
      }
    );
  } catch (error) {
    console.error("Login error:", error);
    res.render("admin-login", { error: "Server error" });
  }
});

// Admin logout
app.get("/admin/logout", (req, res) => {
  req.session.destroy();
  res.redirect("/admin/login");
});

// Admin dashboard
app.get("/admin/dashboard", adminMiddleware, (req, res) => {
  // Get statistics
  Promise.all([
    new Promise((resolve, reject) => {
      db.get("SELECT COUNT(*) as count FROM campaigns", (err, result) => {
        if (err) reject(err);
        else resolve(result.count);
      });
    }),
    new Promise((resolve, reject) => {
      db.get("SELECT COUNT(*) as count FROM users", (err, result) => {
        if (err) reject(err);
        else resolve(result.count);
      });
    }),
    new Promise((resolve, reject) => {
      db.get(
        'SELECT COUNT(*) as count FROM flagged_campaigns WHERE status = "pending"',
        (err, result) => {
          if (err) reject(err);
          else resolve(result.count);
        }
      );
    }),
    new Promise((resolve, reject) => {
      // Get flagged campaigns pending review
      db.all(
        'SELECT fc.*, c.title, c.creator_uid FROM flagged_campaigns fc LEFT JOIN campaigns c ON fc.campaign_id = c.id WHERE fc.status = "pending" LIMIT 10',
        (err, result) => {
          if (err) reject(err);
          else resolve(result || []);
        }
      );
    }),
    new Promise((resolve, reject) => {
      // Get campaigns pending creator re-review (only those with rejection history)
      db.all(
        'SELECT id, title, creator_uid, description, rejection_count FROM campaigns WHERE review_status = "pending" AND rejection_count > 0 AND id NOT IN (SELECT campaign_id FROM flagged_campaigns WHERE status = "pending") LIMIT 10',
        (err, result) => {
          if (err) reject(err);
          else resolve(result || []);
        }
      );
    }),
  ])
    .then(
      ([
        campaignCount,
        userCount,
        pendingCount,
        pendingFlags,
        pendingRereviews,
      ]) => {
        // Combine both lists for display
        const allPendingReviews = [
          ...pendingFlags.map((f) => ({
            id: f.id,
            campaign_id: f.campaign_id,
            title: f.title,
            creator_uid: f.creator_uid,
            reason: f.reason,
            flagged_by: f.flagged_by,
            type: "flagged",
            rejection_count: 0,
          })),
          // Only show creator re-submissions that were actually rejected by admin (rejection_count > 0)
          ...pendingRereviews.map((r) => ({
            id: r.id,
            campaign_id: r.id,
            title: r.title,
            creator_uid: r.creator_uid,
            reason: "Creator re-submission after rejection",
            type: "resubmit",
            rejection_count: r.rejection_count,
          })),
        ];

        res.render("admin-dashboard", {
          admin: req.session.admin,
          stats: {
            campaigns: campaignCount,
            users: userCount,
            pendingReports: pendingCount,
          },
          pendingFlags: allPendingReviews,
        });
      }
    )
    .catch((error) => {
      console.error("Error fetching stats:", error);
      res.render("admin-dashboard", {
        admin: req.session.admin,
        stats: { campaigns: 0, users: 0, pendingReports: 0 },
        pendingFlags: [],
        error: "Error loading statistics",
      });
    });
});

// Dynamic campaign route - SEO-friendly URL (MUST come AFTER admin routes)
app.get("/:slug/:id", (req, res) => {
  const { slug, id } = req.params;

  // Query database for campaign - only show approved campaigns publicly
  const query =
    'SELECT * FROM campaigns WHERE campaign_slug = ? AND public_id = ? AND status = "public" AND review_status = "approved"';

  db.get(query, [slug, id], (err, campaign) => {
    if (err) {
      console.error("Database error:", err.message);
      return res.status(500).send("Server error");
    }

    if (!campaign) {
      return res.status(404).send("Campaign not found");
    }

    // Render campaign page with SEO data
    res.render("campaign", {
      pageTitle: campaign.title,
      pageDescription: campaign.description,
      frameUrl: campaign.frame_image_url,
      campaignId: campaign.id,
    });
  });
});

// Initialize database and start server
initializeDatabase();

app.listen(PORT, () => {
  console.log(`Frame Fusion server running on http://localhost:${PORT}`);
});
