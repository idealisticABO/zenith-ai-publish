const express = require('express');
const { getDb } = require('../db/database');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');

const router = express.Router();

// GET /api/categories — 获取所有分类
router.get('/', (req, res) => {
  const db = getDb();
  const categories = db.prepare('SELECT * FROM categories ORDER BY sort_order ASC, id ASC').all();
  res.json({ categories });
});

// POST /api/categories — 新增分类
router.post('/', authMiddleware, adminMiddleware, (req, res) => {
  const db = getDb();
  const { name, icon, description } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: '请输入分类名称' });

  const existing = db.prepare('SELECT id FROM categories WHERE name=?').get(name.trim());
  if (existing) return res.status(400).json({ error: '分类名称已存在' });

  const maxOrder = db.prepare('SELECT MAX(sort_order) as m FROM categories').get();
  const sortOrder = (maxOrder?.m ?? -1) + 1;

  const result = db.prepare('INSERT INTO categories (name, icon, description, sort_order) VALUES (?,?,?,?)')
    .run(name.trim(), icon || '🏷️', description || '', sortOrder);
  res.json({ id: result.lastInsertRowid, name: name.trim(), icon, description, sort_order: sortOrder });
});

// PUT /api/categories/reorder — 拖拽排序（必须注册在 /:id 之前）
router.put('/reorder', authMiddleware, adminMiddleware, (req, res) => {
  const db = getDb();
  const { ids } = req.body;
  if (!Array.isArray(ids)) return res.status(400).json({ error: 'ids must be an array' });

  const stmt = db.prepare('UPDATE categories SET sort_order=? WHERE id=?');
  const tx = db.transaction(() => {
    ids.forEach((id, index) => stmt.run(index, id));
  });
  tx();
  res.json({ success: true });
});

// PUT /api/categories/:id — 修改分类 (包含改名时的全局应用同步)
router.put('/:id', authMiddleware, adminMiddleware, (req, res) => {
  const db = getDb();
  const { name, icon, description } = req.body;

  const category = db.prepare('SELECT * FROM categories WHERE id=?').get(req.params.id);
  if (!category) return res.status(404).json({ error: '分类不存在' });
  if (!name || !name.trim()) return res.status(400).json({ error: '请输入分类名称' });

  const dup = db.prepare('SELECT id FROM categories WHERE name=? AND id!=?').get(name.trim(), req.params.id);
  if (dup) return res.status(400).json({ error: '分类名称已存在' });

  const oldName = category.name;
  const newName = name.trim();

  const tx = db.transaction(() => {
    // 1. 更新分类本身
    db.prepare('UPDATE categories SET name=?, icon=?, description=? WHERE id=?')
      .run(newName, icon || '🏷️', description || '', req.params.id);

    // 2. 如果改名了，同步更新所有绑定的应用标签
    if (oldName !== newName) {
      const apps = db.prepare("SELECT id, category FROM apps WHERE category LIKE '%' || ? || '%'").all(oldName);
      const updateApp = db.prepare('UPDATE apps SET category=? WHERE id=?');

      for (const app of apps) {
        if (!app.category) continue;
        // 分割 -> 替换对应的标签 -> 重新组合
        const cats = app.category.split(',').map(c => c.trim());
        if (cats.includes(oldName)) {
          const newCats = cats.map(c => c === oldName ? newName : c);
          updateApp.run(newCats.join(', '), app.id);
        }
      }
    }
  });

  tx();
  res.json({ success: true });
});

// DELETE /api/categories/:id — 删除分类 (包含全局应用标签清理)
router.delete('/:id', authMiddleware, adminMiddleware, (req, res) => {
  const db = getDb();
  const category = db.prepare('SELECT * FROM categories WHERE id=?').get(req.params.id);
  if (!category) return res.status(404).json({ error: '分类不存在' });

  const oldName = category.name;

  const tx = db.transaction(() => {
    // 1. 删除分类
    db.prepare('DELETE FROM categories WHERE id=?').run(req.params.id);

    // 2. 清理应用中残留的该标签
    const apps = db.prepare("SELECT id, category FROM apps WHERE category LIKE '%' || ? || '%'").all(oldName);
    const updateApp = db.prepare('UPDATE apps SET category=? WHERE id=?');

    for (const app of apps) {
      if (!app.category) continue;
      const cats = app.category.split(',').map(c => c.trim());
      if (cats.includes(oldName)) {
        // 过滤掉被删除的标签
        const newCats = cats.filter(c => c !== oldName);
        updateApp.run(newCats.join(', '), app.id);
      }
    }
  });

  tx();
  res.json({ success: true });
});

// PUT /api/categories/reorder route was moved above to avoid /:id conflict.

module.exports = router;
