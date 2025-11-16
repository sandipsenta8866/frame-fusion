const bcrypt = require("bcrypt");
const { db, initializeDatabase } = require("./database");

// Initialize database first
initializeDatabase();

// Wait for database to initialize
setTimeout(async () => {
  const email = "admin@frameusion.com";
  const password = "admin123";
  const displayName = "Admin";

  try {
    // Hash the password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Insert admin user
    const query = `
      INSERT OR REPLACE INTO admins (email, password_hash, display_name, role, is_active)
      VALUES (?, ?, ?, ?, 1)
    `;

    db.run(
      query,
      [email, hashedPassword, displayName, "admin"],
      function (err) {
        if (err) {
          console.error("Error creating admin user:", err.message);
        } else {
          console.log("✓ Admin user created successfully!");
          console.log("  Email: admin@frameusion.com");
          console.log("  Password: admin123");
          console.log(
            "\nYou can now login at: http://localhost:3000/admin/login"
          );
        }

        // Close database
        db.close();
        process.exit(0);
      }
    );
  } catch (error) {
    console.error("Error:", error.message);
    db.close();
    process.exit(1);
  }
}, 1000);
