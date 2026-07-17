const db = require('better-sqlite3')('db/zenith.db');
const rows = db.prepare('SELECT id,name,workflow_file FROM apps WHERE workflow_file LIKE ?').all('%1778662393561%');
console.log('apps using shared wf:', JSON.stringify(rows));
const idx = db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_apps%'").all();
console.log('indexes:', idx.map(r => r.name).join(', '));
