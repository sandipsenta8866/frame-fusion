const sqlite3 = require("sqlite3").verbose();
const fs = require("fs");
const path = require("path");

// Create database connection
const dbPath = path.join(__dirname, "app.db");
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error("Error opening database:", err.message);
  } else {
    console.log("Connected to SQLite database");
  }
});

// Initialize database with schema
function initializeDatabase() {
  const schemaPath = path.join(__dirname, "schema.sql");
  const schema = fs.readFileSync(schemaPath, "utf8");

  db.exec(schema, (err) => {
    if (err) {
      console.error("Error initializing database:", err.message);
    } else {
      console.log("Database initialized successfully");
      // Run migrations
      runMigrations();
    }
  });
}

// Run database migrations
function runMigrations() {
  // Add parent_comment_id column to comments table if it doesn't exist
  db.all("PRAGMA table_info(comments)", (err, columns) => {
    if (err) {
      console.error("Error checking table schema:", err.message);
      return;
    }

    const hasParentCommentId = columns.some(
      (col) => col.name === "parent_comment_id"
    );

    if (!hasParentCommentId) {
      console.log("Adding parent_comment_id column to comments table...");
      db.run(
        `ALTER TABLE comments ADD COLUMN parent_comment_id INTEGER`,
        (err) => {
          if (err) {
            console.error(
              "Error adding parent_comment_id column:",
              err.message
            );
          } else {
            console.log("Successfully added parent_comment_id column");
          }
        }
      );
    }
  });

  // Check if admins table exists, if not create it
  db.all(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='admins'",
    (err, result) => {
      if (err) {
        console.error("Error checking admins table:", err.message);
        return;
      }

      if (!result || result.length === 0) {
        console.log("Creating admins table...");
        const adminTableQuery = `
        CREATE TABLE admins (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          email TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          display_name TEXT,
          role TEXT DEFAULT 'moderator',
          is_active BOOLEAN DEFAULT 1,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `;
        db.run(adminTableQuery, (err) => {
          if (err) {
            console.error("Error creating admins table:", err.message);
          } else {
            console.log("Successfully created admins table");
          }
        });
      }
    }
  );

  // Check if flagged_campaigns table exists
  db.all(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='flagged_campaigns'",
    (err, result) => {
      if (err) {
        console.error("Error checking flagged_campaigns table:", err.message);
        return;
      }

      if (!result || result.length === 0) {
        console.log("Creating flagged_campaigns table...");
        const flaggedTableQuery = `
        CREATE TABLE flagged_campaigns (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          campaign_id INTEGER NOT NULL,
          reason TEXT NOT NULL,
          flagged_by TEXT,
          status TEXT DEFAULT 'pending',
          admin_notes TEXT,
          moderated_by TEXT,
          moderated_at DATETIME,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (campaign_id) REFERENCES campaigns(id),
          FOREIGN KEY (flagged_by) REFERENCES users(firebase_uid),
          FOREIGN KEY (moderated_by) REFERENCES admins(email)
        )
      `;
        db.run(flaggedTableQuery, (err) => {
          if (err) {
            console.error(
              "Error creating flagged_campaigns table:",
              err.message
            );
          } else {
            console.log("Successfully created flagged_campaigns table");
          }
        });
      }
    }
  );

  // Check if banned_users table exists
  db.all(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='banned_users'",
    (err, result) => {
      if (err) {
        console.error("Error checking banned_users table:", err.message);
        return;
      }

      if (!result || result.length === 0) {
        console.log("Creating banned_users table...");
        const bannedTableQuery = `
        CREATE TABLE banned_users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_uid TEXT NOT NULL,
          reason TEXT NOT NULL,
          banned_by TEXT NOT NULL,
          banned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_uid) REFERENCES users(firebase_uid),
          FOREIGN KEY (banned_by) REFERENCES admins(email)
        )
      `;
        db.run(bannedTableQuery, (err) => {
          if (err) {
            console.error("Error creating banned_users table:", err.message);
          } else {
            console.log("Successfully created banned_users table");
          }
        });
      }
    }
  );

  // Add review_status and rejection_count columns to campaigns if they don't exist
  db.all("PRAGMA table_info(campaigns)", (err, columns) => {
    if (err) {
      console.error("Error checking campaigns table:", err.message);
      return;
    }

    const hasReviewStatus = columns.some((col) => col.name === "review_status");
    const hasRejectionCount = columns.some(
      (col) => col.name === "rejection_count"
    );

    if (!hasReviewStatus) {
      console.log("Adding review_status column to campaigns table...");
      db.run(
        `ALTER TABLE campaigns ADD COLUMN review_status TEXT DEFAULT 'approved'`,
        (err) => {
          if (err) {
            console.error("Error adding review_status column:", err.message);
          } else {
            console.log("Successfully added review_status column");
          }
        }
      );
    }

    if (!hasRejectionCount) {
      console.log("Adding rejection_count column to campaigns table...");
      db.run(
        `ALTER TABLE campaigns ADD COLUMN rejection_count INTEGER DEFAULT 0`,
        (err) => {
          if (err) {
            console.error("Error adding rejection_count column:", err.message);
          } else {
            console.log("Successfully added rejection_count column");
          }
        }
      );
    }
  });

  // Check if campaign_reviews table exists
  db.all(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='campaign_reviews'",
    (err, result) => {
      if (err) {
        console.error("Error checking campaign_reviews table:", err.message);
        return;
      }

      if (!result || result.length === 0) {
        console.log("Creating campaign_reviews table...");
        const reviewsTableQuery = `
        CREATE TABLE campaign_reviews (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          campaign_id INTEGER NOT NULL,
          admin_email TEXT NOT NULL,
          action TEXT NOT NULL,
          feedback TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (campaign_id) REFERENCES campaigns(id),
          FOREIGN KEY (admin_email) REFERENCES admins(email)
        )
      `;
        db.run(reviewsTableQuery, (err) => {
          if (err) {
            console.error(
              "Error creating campaign_reviews table:",
              err.message
            );
          } else {
            console.log("Successfully created campaign_reviews table");
          }
        });
      }
    }
  );
}

module.exports = {
  db,
  initializeDatabase,
};
