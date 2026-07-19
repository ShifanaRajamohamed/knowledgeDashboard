const express = require('express');
const { body, validationResult } = require('express-validator');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/rbac');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const Document = require('../models/Document');

const router = express.Router();

// All admin routes require authentication + admin role
router.use(authenticate, authorize('admin'));

// GET /api/admin/users — list all users
router.get('/users', async (req, res) => {
  const { page = 1, limit = 20, search, role, isActive } = req.query;
  const skip = (parseInt(page) - 1) * parseInt(limit);

  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    let list = [...mockStore.users];

    if (search) {
      const q = String(search).toLowerCase();
      list = list.filter(u => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
    }
    if (role) list = list.filter(u => u.role === role);
    if (isActive !== undefined) list = list.filter(u => u.isActive === (isActive === 'true'));

    const total = list.length;
    const paginated = list.slice(skip, skip + parseInt(limit));

    return res.json({
      users: paginated,
      pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) }
    });
  }

  const query = {};
  if (search) query.$or = [
    { name: { $regex: search, $options: 'i' } },
    { email: { $regex: search, $options: 'i' } },
  ];
  if (role) query.role = role;
  if (isActive !== undefined) query.isActive = isActive === 'true';

  const [users, total] = await Promise.all([
    User.find(query).sort({ createdAt: -1 }).skip(skip).limit(parseInt(limit)),
    User.countDocuments(query),
  ]);

  res.json({ users, pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) } });
});

// POST /api/admin/users — create user
router.post('/users', [
  body('name').trim().isLength({ min: 2 }),
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }),
  body('role').isIn(['admin', 'manager', 'developer', 'employee']),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    const existing = mockStore.users.find(u => u.email === req.body.email);
    if (existing) return res.status(409).json({ error: 'User already exists.' });

    const user = {
      _id: `mock-user-${Date.now()}`,
      name: req.body.name,
      email: req.body.email,
      role: req.body.role,
      department: req.body.department || 'Other',
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    mockStore.users.push(user);
    return res.status(201).json(user);
  }

  const user = await User.create(req.body);

  await AuditLog.create({
    user: req.user._id,
    userEmail: req.user.email,
    action: 'user.created',
    resource: user._id.toString(),
    details: { name: user.name, email: user.email, role: user.role },
  });

  res.status(201).json(user);
});

// PATCH /api/admin/users/:id/role — change user role
router.patch('/users/:id/role', [
  body('role').isIn(['admin', 'manager', 'developer', 'employee']),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    const user = mockStore.users.find(u => u._id === req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    user.role = req.body.role;
    return res.json(user);
  }

  const user = await User.findByIdAndUpdate(
    req.params.id,
    { role: req.body.role },
    { new: true }
  );
  if (!user) return res.status(404).json({ error: 'User not found.' });

  await AuditLog.create({
    user: req.user._id,
    userEmail: req.user.email,
    action: 'admin.role_changed',
    resource: user._id.toString(),
    details: { targetUser: user.email, newRole: req.body.role },
  });

  res.json(user);
});

// PATCH /api/admin/users/:id/toggle — activate/deactivate user
router.patch('/users/:id/toggle', async (req, res) => {
  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    const user = mockStore.users.find(u => u._id === req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user._id === req.user._id) return res.status(400).json({ error: 'Cannot deactivate yourself.' });
    user.isActive = !user.isActive;
    return res.json(user);
  }

  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  if (user._id.toString() === req.user._id.toString()) {
    return res.status(400).json({ error: 'Cannot deactivate yourself.' });
  }

  user.isActive = !user.isActive;
  await user.save();

  await AuditLog.create({
    user: req.user._id,
    userEmail: req.user.email,
    action: user.isActive ? 'user.updated' : 'user.deactivated',
    resource: user._id.toString(),
    details: { targetUser: user.email, isActive: user.isActive },
  });

  res.json(user);
});

// DELETE /api/admin/users/:id
router.delete('/users/:id', async (req, res) => {
  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    const index = mockStore.users.findIndex(u => u._id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'User not found.' });
    if (req.params.id === req.user._id) return res.status(400).json({ error: 'Cannot delete yourself.' });
    mockStore.users.splice(index, 1);
    return res.json({ message: 'User deleted in mock mode.' });
  }

  if (req.params.id === req.user._id.toString()) {
    return res.status(400).json({ error: 'Cannot delete yourself.' });
  }

  const user = await User.findByIdAndDelete(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found.' });

  // Transfer owned documents to admin
  await Document.updateMany({ uploadedBy: req.params.id }, { uploadedBy: req.user._id });

  res.json({ message: 'User deleted.' });
});

// GET /api/admin/audit-logs
router.get('/audit-logs', async (req, res) => {
  const { page = 1, limit = 50, action, userId, startDate, endDate } = req.query;
  const skip = (parseInt(page) - 1) * parseInt(limit);

  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    let list = [...mockStore.auditLogs];
    if (action) list = list.filter(l => l.action === action);

    const total = list.length;
    const paginated = list.slice(skip, skip + parseInt(limit));
    return res.json({ logs: paginated, pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) } });
  }

  const query = {};
  if (action) query.action = action;
  if (userId) query.user = userId;
  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) query.createdAt.$gte = new Date(startDate);
    if (endDate) query.createdAt.$lte = new Date(endDate);
  }

  const [logs, total] = await Promise.all([
    AuditLog.find(query)
      .populate('user', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit)),
    AuditLog.countDocuments(query),
  ]);

  res.json({ logs, pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) } });
});

// GET /api/admin/stats — system health stats
router.get('/stats', async (req, res) => {
  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    return res.json({
      users: mockStore.users.length,
      documents: mockStore.documents.length,
      auditLogs: mockStore.auditLogs.length,
    });
  }

  const [userCount, docCount, logCount] = await Promise.all([
    User.countDocuments(),
    Document.countDocuments(),
    AuditLog.countDocuments(),
  ]);
  res.json({ users: userCount, documents: docCount, auditLogs: logCount });
});

module.exports = router;
