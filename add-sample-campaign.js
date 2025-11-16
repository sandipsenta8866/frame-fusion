const { db, initializeDatabase } = require("./database");

// Initialize database first
initializeDatabase();

// Wait a bit for database to initialize
setTimeout(() => {
  // Sample campaign data
  const sampleCampaign = {
    creator_uid: null,
    title: "Golden Frame Campaign",
    description:
      "Add a beautiful golden frame to your photos and share with friends!",
    frame_image_url: "/img/default-frame.png",
    campaign_slug: "golden-frame",
    public_id: "demo123",
    status: "public",
    download_count: 0,
  };

  // Insert sample campaign
  const query = `
    INSERT OR IGNORE INTO campaigns 
    (creator_uid, title, description, frame_image_url, campaign_slug, public_id, status, download_count)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `;

  db.run(
    query,
    [
      sampleCampaign.creator_uid,
      sampleCampaign.title,
      sampleCampaign.description,
      sampleCampaign.frame_image_url,
      sampleCampaign.campaign_slug,
      sampleCampaign.public_id,
      sampleCampaign.status,
      sampleCampaign.download_count,
    ],
    function (err) {
      if (err) {
        console.error("Error inserting sample campaign:", err.message);
      } else {
        console.log("✓ Sample campaign added successfully!");
        console.log("  Visit: http://localhost:3000/golden-frame/demo123");
      }

      // Close database
      db.close();
    }
  );
}, 1000);
