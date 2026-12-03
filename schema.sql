-- جلورا ميت — قاعدة البيانات (تتنفذ مرة واحدة في D1 Console)
CREATE TABLE IF NOT EXISTS admins (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE, pass_hash TEXT, salt TEXT, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS admin_sessions (token TEXT PRIMARY KEY, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS subscribers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, phone TEXT UNIQUE, pass_hash TEXT, salt TEXT, details TEXT, status TEXT DEFAULT 'pending', whiteboard INTEGER DEFAULT 0, calc INTEGER DEFAULT 0, max_participants INTEGER DEFAULT 5, max_rooms INTEGER DEFAULT 1, max_minutes INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS subscriber_sessions (token TEXT PRIMARY KEY, subscriber_id INTEGER, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, owner_id INTEGER, title TEXT, max_participants INTEGER DEFAULT 5, whiteboard_enabled INTEGER DEFAULT 0, calc_enabled INTEGER DEFAULT 0, max_minutes INTEGER DEFAULT 50, created_at TEXT DEFAULT (datetime('now')), last_active TEXT DEFAULT (datetime('now')), closed INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS participants (room_code TEXT, peer_id TEXT, name TEXT, is_host INTEGER DEFAULT 0, sharing INTEGER DEFAULT 0, joined_at TEXT DEFAULT (datetime('now')), last_seen INTEGER, PRIMARY KEY (room_code, peer_id));
CREATE TABLE IF NOT EXISTS signals (id INTEGER PRIMARY KEY AUTOINCREMENT, room_code TEXT, from_peer TEXT, to_peer TEXT, type TEXT, data TEXT, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS chat (id INTEGER PRIMARY KEY AUTOINCREMENT, room_code TEXT, peer_id TEXT, name TEXT, text TEXT, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS strokes (id INTEGER PRIMARY KEY AUTOINCREMENT, room_code TEXT, peer_id TEXT, data TEXT, created_at TEXT DEFAULT (datetime('now')));
INSERT INTO settings (key, value) VALUES ('site_name', 'جلورا ميت'), ('show_control', '1');
INSERT INTO admins (username, pass_hash, salt) VALUES ('اسماء', '17cc763b1953f5bbdc1ba3e484e7da835641f5a19e71ef4a27d8b9e3b1727b42', '5b35d72bface6576');
