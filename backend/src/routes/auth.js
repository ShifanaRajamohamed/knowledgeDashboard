const express = require('express');
const { body, validationResult } = require('express-validator');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

const generateToken = (userId) =>
  jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: '7d' });

// POST /api/auth/register
router.post('/register', [
  body('name').trim().isLength({ min: 2 }).withMessage('Name must be at least 2 characters'),
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { name, email, password, department } = req.body;

  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    const existing = mockStore.users.find(u => u.email === email);
    if (existing) return res.status(409).json({ error: 'Email already registered.' });

    const user = {
      _id: `mock-user-${Date.now()}`,
      name,
      email,
      role: mockStore.users.length === 0 ? 'admin' : 'employee',
      department,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    mockStore.users.push(user);
    const token = generateToken(user._id);
    return res.status(201).json({ token, user });
  }

  const existingUser = await User.findOne({ email });
  if (existingUser) return res.status(409).json({ error: 'Email already registered.' });

  // First user becomes admin
  const count = await User.countDocuments();
  const role = count === 0 ? 'admin' : 'employee';

  const user = await User.create({ name, email, password, department, role });
  const token = generateToken(user._id);

  await AuditLog.create({
    user: user._id,
    userEmail: user.email,
    action: 'user.register',
    details: { name, email },
    ipAddress: req.ip,
  });

  res.status(201).json({ token, user });
});

// POST /api/auth/login
router.post('/login', [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty(),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { email, password } = req.body;

  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    const user = mockStore.users.find(u => u.email === email);
    if (!user) return res.status(401).json({ error: 'Invalid email or password.' });
    if (!user.isActive) return res.status(403).json({ error: 'Account deactivated.' });
    const token = generateToken(user._id);
    return res.json({ token, user });
  }

  const user = await User.findOne({ email }).select('+password');

  if (!user || !(await user.comparePassword(password))) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  if (!user.isActive) {
    return res.status(403).json({ error: 'Account deactivated. Contact admin.' });
  }

  user.lastLogin = new Date();
  await user.save();

  const token = generateToken(user._id);

  await AuditLog.create({
    user: user._id,
    userEmail: user.email,
    action: 'user.login',
    ipAddress: req.ip,
  });

  res.json({ token, user });
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  res.json(req.user);
});

// POST /api/auth/logout (client-side, just log it)
router.post('/logout', authenticate, async (req, res) => {
  await AuditLog.create({
    user: req.user._id,
    userEmail: req.user.email,
    action: 'user.logout',
    ipAddress: req.ip,
  });
  res.json({ message: 'Logged out successfully.' });
});

module.exports = router;
