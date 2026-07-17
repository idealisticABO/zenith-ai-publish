const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, 'zenith.db');

let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema();
  }
  return db;
}

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_uid TEXT UNIQUE NOT NULL,
      username TEXT UNIQUE NOT NULL,
      nickname TEXT DEFAULT '',
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'user' CHECK(role IN ('user','admin')),
      avatar TEXT DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS apps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      description TEXT DEFAULT '',
      long_description TEXT DEFAULT '',
      cover_image TEXT DEFAULT NULL,
      workflow_file TEXT NOT NULL,
      category TEXT DEFAULT 'ComfyUI 应用',
      prompt_node_id TEXT DEFAULT NULL,
      negative_prompt_node_id TEXT DEFAULT NULL,
      image_node_id TEXT DEFAULT NULL,
      is_published INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 0,
      usage_count INTEGER DEFAULT 0,
      workflow_config TEXT DEFAULT NULL,
      created_by INTEGER REFERENCES users(id),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      app_id INTEGER REFERENCES apps(id),
      user_id INTEGER REFERENCES users(id),
      prompt TEXT DEFAULT '',
      negative_prompt TEXT DEFAULT '',
      input_images TEXT DEFAULT '[]',
      comfyui_prompt_id TEXT,
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending','queued','running','completed','failed','cancelled')),
      result_images TEXT DEFAULT '[]',
      result_text TEXT DEFAULT '[]',
      error_message TEXT DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      completed_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS comfyui_servers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      url TEXT NOT NULL,
      is_public INTEGER DEFAULT 1,
      created_by INTEGER REFERENCES users(id),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Default settings
    INSERT OR IGNORE INTO settings (key, value) VALUES
      ('comfyui_url', 'http://127.0.0.1:8188'),
      ('site_name', 'Zenith AI'),
      ('site_description', '基于 ComfyUI 的强大 AI 图像处理工具集'),
      ('allow_registration', 'true'),
      ('max_concurrent_tasks', '3'),
      ('siliconflow_api_key', ''),
      ('siliconflow_model', 'Pro/zai-org/GLM-5.1'),
      ('comfyui_models_path', ''),
      ('gemini_api_key', ''),
      ('gemini_api_url', 'https://ai.t8star.org'),
      ('gemini_model', 'gemini-3.1-flash-image-preview-2k'),
      ('chatgpt_model', 'gpt-image-2'),
      ('ai_chat_url', 'http://10.10.0.4:3000/');

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      icon TEXT DEFAULT '🏷️',
      description TEXT DEFAULT '',
      sort_order INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Seed default categories only on the very first init (handled in JS, not here)

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      type TEXT DEFAULT 'info' CHECK(type IN ('info','success','warning','error')),
      is_published INTEGER DEFAULT 1,
      created_by INTEGER REFERENCES users(id),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Default admin will be created in server startup if not exists
  `);

  // One-time seed of default categories: only when the table is empty AND seed has never been done.
  // This prevents user-deleted categories from coming back after restart.
  try {
    const seededRow = db.prepare("SELECT value FROM settings WHERE key='categories_seeded'").get();
    const seeded = seededRow && seededRow.value === '1';
    const catCount = db.prepare('SELECT COUNT(*) AS c FROM categories').get().c;
    if (!seeded && catCount === 0) {
      const ins = db.prepare('INSERT INTO categories (name, icon, description, sort_order) VALUES (?,?,?,?)');
      ins.run('ComfyUI 应用', '✨', '全部 AI 图像生成与处理', 0);
      ins.run('SLG 美术应用', '⚡', 'SLG 游戏美术资源生成', 1);
      ins.run('AI工具', '🛠️', '实用 AI 辅助工具集', 2);
    }
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('categories_seeded','1')").run();
  } catch (e) { /* ignore */ }

  // Default ComfyUI server
  const defaultServer = db.prepare('SELECT id FROM comfyui_servers').get();
  if (!defaultServer) {
    db.prepare("INSERT INTO comfyui_servers (name, url, is_public) VALUES (?,?,?)").run('本地 ComfyUI', 'http://127.0.0.1:8188', 1);
  }

  // Migration: add workflow_config column if not exists
  try {
    db.exec(`ALTER TABLE apps ADD COLUMN workflow_config TEXT DEFAULT NULL`);
  } catch (e) { /* already exists */ }
  // Migration: add new user columns
  try { db.exec(`ALTER TABLE users ADD COLUMN user_uid TEXT DEFAULT ''`); } catch (e) {}
  try { db.exec(`ALTER TABLE users ADD COLUMN nickname TEXT DEFAULT ''`); } catch (e) {}
  try { db.exec(`ALTER TABLE users ADD COLUMN comfyui_url TEXT DEFAULT ''`); } catch (e) {}
  try { db.exec(`ALTER TABLE tasks ADD COLUMN comparer_outputs TEXT DEFAULT NULL`); } catch (e) {}
  try { db.exec(`ALTER TABLE settings ADD COLUMN description TEXT DEFAULT ''`); } catch (e) {}
  // Migration: add icon and description to categories table
  try { db.exec(`ALTER TABLE categories ADD COLUMN icon TEXT DEFAULT '🏷️'`); } catch (e) {}
  try { db.exec(`ALTER TABLE categories ADD COLUMN description TEXT DEFAULT ''`); } catch (e) {}
  // Update default icons and descriptions for seeded categories
  db.prepare("UPDATE categories SET icon='✨', description='全部 AI 图像生成与处理' WHERE name='ComfyUI 应用' AND icon='🏷️'").run();
  db.prepare("UPDATE categories SET icon='⚡', description='SLG 游戏美术资源生成' WHERE name='SLG 美术应用' AND icon='🏷️'").run();
  db.prepare("UPDATE categories SET icon='🛠️', description='实用 AI 辅助工具集' WHERE name='AI工具' AND icon='🏷️'").run();

  // Migration: add app_type and RunningHub fields to apps
  try { db.exec(`ALTER TABLE apps ADD COLUMN app_type TEXT DEFAULT 'comfyui'`); } catch (e) {}
  try { db.exec(`ALTER TABLE apps ADD COLUMN runninghub_workflow_id TEXT DEFAULT NULL`); } catch (e) {}
  try { db.exec(`ALTER TABLE apps ADD COLUMN runninghub_node_info TEXT DEFAULT NULL`); } catch (e) {}
  // Migration: cover_video for hover preview
  try { db.exec(`ALTER TABLE apps ADD COLUMN cover_video TEXT DEFAULT NULL`); } catch (e) {}

  // RunningHub tasks table
  db.exec(`
    CREATE TABLE IF NOT EXISTS runninghub_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id),
      workflow_id TEXT NOT NULL,
      rh_task_id TEXT NOT NULL,
      status TEXT DEFAULT 'RUNNING',
      node_info TEXT DEFAULT '[]',
      result_files TEXT DEFAULT '[]',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      completed_at DATETIME
    )
  `);

  // Migration: task_type for RunningHub tasks in main tasks table
  try { db.exec(`ALTER TABLE tasks ADD COLUMN task_type TEXT DEFAULT 'comfyui'`); } catch (e) {}
  // Migration: favorite/bookmark support
  try { db.exec(`ALTER TABLE tasks ADD COLUMN is_favorited INTEGER DEFAULT 0`); } catch (e) {}
  // Migration: per-user notifications read watermark
  try { db.exec(`ALTER TABLE users ADD COLUMN notifications_read_at DATETIME DEFAULT NULL`); } catch (e) {}

  // Indexes for common apps queries
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_apps_published_sort ON apps (is_published, sort_order DESC, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_apps_app_type ON apps (app_type);
    CREATE INDEX IF NOT EXISTS idx_apps_category ON apps (category);
  `);

  // Default RunningHub settings
  const hasRhUrl = db.prepare("SELECT value FROM settings WHERE key='runninghub_api_url'").get();
  if (!hasRhUrl) db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('runninghub_api_url', 'https://www.runninghub.cn')").run();
  const hasRhToken = db.prepare("SELECT value FROM settings WHERE key='runninghub_api_token'").get();
  if (!hasRhToken) db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('runninghub_api_token', '')").run();

  // Assign UIDs to existing users without one
  const usersWithoutUid = db.prepare("SELECT id FROM users WHERE user_uid='' OR user_uid IS NULL").all();
  for (const u of usersWithoutUid) {
    const uid = generateUid(db);
    db.prepare('UPDATE users SET user_uid=? WHERE id=?').run(uid, u.id);
  }
}

function generateUid(db) {
  let uid;
  do {
    uid = String(Math.floor(100000 + Math.random() * 900000));
  } while (db.prepare('SELECT id FROM users WHERE user_uid=?').get(uid));
  return uid;
}

module.exports = { getDb, generateUid };

module.exports = { getDb };
