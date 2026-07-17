const db = require('better-sqlite3')('db/zenith.db');
const rows = db.prepare("SELECT id,name,slug,workflow_file,workflow_config FROM apps WHERE name='p4-e2e-test'").all();
for (const r of rows) {
  const cfg = r.workflow_config ? JSON.parse(r.workflow_config) : null;
  console.log(JSON.stringify({ id: r.id, slug: r.slug, wf: r.workflow_file, version: cfg?.version, controls: cfg?.controls?.length }));
}
if (!rows.length) console.log('not found');
if (process.argv[2] === 'clean' && rows.length) {
  for (const r of rows) {
    db.prepare('DELETE FROM tasks WHERE app_id=?').run(r.id);
    db.prepare('DELETE FROM apps WHERE id=?').run(r.id);
  }
  console.log('cleaned', rows.length);
}
