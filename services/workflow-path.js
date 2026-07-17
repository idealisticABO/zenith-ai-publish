const path = require('path');

const WORKFLOWS_DIR = path.join(__dirname, '..', 'uploads', 'workflows');

// Resolve a client/DB-supplied workflow_file to an absolute path,
// rejecting anything outside uploads/workflows (path traversal guard).
function resolveWorkflowPath(workflowFile) {
  if (!workflowFile || typeof workflowFile !== 'string') return null;
  const abs = path.resolve(__dirname, '..', workflowFile);
  const rel = path.relative(WORKFLOWS_DIR, abs);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return abs;
}

module.exports = { resolveWorkflowPath, WORKFLOWS_DIR };
