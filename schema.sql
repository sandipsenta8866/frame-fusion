-- Frame Fusion Database Schema

-- Users table
CREATE TABLE IF NOT EXISTS users (
  firebase_uid TEXT PRIMARY KEY,
  email TEXT,
  display_name TEXT,
  username TEXT UNIQUE,
  photo_url TEXT,
  is_verified BOOLEAN DEFAULT 0,
  is_premium BOOLEAN DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Campaigns table
CREATE TABLE IF NOT EXISTS campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  creator_uid TEXT,
  title TEXT NOT NULL,
  description TEXT,
  frame_image_url TEXT NOT NULL,
  campaign_slug TEXT UNIQUE NOT NULL,
  public_id TEXT UNIQUE NOT NULL,
  status TEXT DEFAULT 'public',
  review_status TEXT DEFAULT 'approved',
  rejection_count INTEGER DEFAULT 0,
  download_count INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (creator_uid) REFERENCES users(firebase_uid)
);

-- Create indexes for faster lookups
CREATE INDEX IF NOT EXISTS idx_campaign_slug ON campaigns(campaign_slug);
CREATE INDEX IF NOT EXISTS idx_public_id ON campaigns(public_id);
CREATE INDEX IF NOT EXISTS idx_status ON campaigns(status);
CREATE INDEX IF NOT EXISTS idx_review_status ON campaigns(review_status);
CREATE INDEX IF NOT EXISTS idx_creator_uid ON campaigns(creator_uid);

-- Follows table for social features
CREATE TABLE IF NOT EXISTS follows (
  follower_uid TEXT NOT NULL,
  following_uid TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (follower_uid, following_uid),
  FOREIGN KEY (follower_uid) REFERENCES users(firebase_uid),
  FOREIGN KEY (following_uid) REFERENCES users(firebase_uid)
);

-- Comments table
CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id INTEGER NOT NULL,
  author_uid TEXT NOT NULL,
  body TEXT NOT NULL,
  parent_comment_id INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id),
  FOREIGN KEY (author_uid) REFERENCES users(firebase_uid),
  FOREIGN KEY (parent_comment_id) REFERENCES comments(id)
);

-- Create indexes for faster lookups
CREATE INDEX IF NOT EXISTS idx_follows_follower ON follows(follower_uid);
CREATE INDEX IF NOT EXISTS idx_follows_following ON follows(following_uid);
CREATE INDEX IF NOT EXISTS idx_comments_campaign ON comments(campaign_id);
CREATE INDEX IF NOT EXISTS idx_comments_author ON comments(author_uid);

-- Admins table for admin authentication
CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT,
  role TEXT DEFAULT 'moderator',
  is_active BOOLEAN DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Flagged campaigns for moderation queue
CREATE TABLE IF NOT EXISTS flagged_campaigns (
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
);

-- Banned users table
CREATE TABLE IF NOT EXISTS banned_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_uid TEXT NOT NULL,
  reason TEXT NOT NULL,
  banned_by TEXT NOT NULL,
  banned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_uid) REFERENCES users(firebase_uid),
  FOREIGN KEY (banned_by) REFERENCES admins(email)
);

-- Create indexes for moderation tables
CREATE INDEX IF NOT EXISTS idx_flagged_campaign_id ON flagged_campaigns(campaign_id);
CREATE INDEX IF NOT EXISTS idx_flagged_status ON flagged_campaigns(status);
CREATE INDEX IF NOT EXISTS idx_banned_user_uid ON banned_users(user_uid);

-- Campaign reviews table for tracking review history
CREATE TABLE IF NOT EXISTS campaign_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id INTEGER NOT NULL,
  admin_email TEXT NOT NULL,
  action TEXT NOT NULL,
  feedback TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id),
  FOREIGN KEY (admin_email) REFERENCES admins(email)
);

-- Create indexes for campaign reviews
CREATE INDEX IF NOT EXISTS idx_campaign_reviews_campaign ON campaign_reviews(campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_reviews_admin ON campaign_reviews(admin_email);
