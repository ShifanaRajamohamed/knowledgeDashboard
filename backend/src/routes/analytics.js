const express = require('express');
const { authenticate } = require('../middleware/auth');
const Document = require('../models/Document');
const User = require('../models/User');
const Workflow = require('../models/Workflow');
const AuditLog = require('../models/AuditLog');
const redis = require('../services/redisService');

const router = express.Router();

// GET /api/analytics/overview — main dashboard KPIs
router.get('/overview', authenticate, async (req, res) => {
  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    const totalDocs = mockStore.documents.length;
    const totalUsers = mockStore.users.length;
    const activeUsers = mockStore.users.filter(u => u.isActive).length;
    const totalWfs = mockStore.workflows.length;
    
    const successCount = mockStore.workflows.reduce((sum, w) => sum + (w.successRuns || 0), 0);
    const failedCount = mockStore.workflows.reduce((sum, w) => sum + (w.failedRuns || 0), 0);
    const totalRuns = successCount + failedCount;

    return res.json({
      documents: { total: totalDocs, processing: 0 },
      users: { total: totalUsers, activeThisWeek: activeUsers },
      workflows: {
        total: totalWfs,
        successRate: totalRuns > 0 ? Math.round((successCount / totalRuns) * 100) : 100,
      },
      queries: { total: 42 },
    });
  }

  const cacheKey = 'analytics:overview';
  const cached = await redis.get(cacheKey);
  if (cached) return res.json(cached);

  const [
    totalDocuments,
    processingDocuments,
    totalUsers,
    activeUsers,
    totalWorkflows,
    totalQueries,
    failedWorkflows,
    successfulWorkflows,
  ] = await Promise.all([
    Document.countDocuments({ status: 'ready' }),
    Document.countDocuments({ status: 'processing' }),
    User.countDocuments({ isActive: true }),
    User.countDocuments({ isActive: true, lastLogin: { $gte: new Date(Date.now() - 7 * 86400000) } }),
    Workflow.countDocuments({ isActive: true }),
    AuditLog.countDocuments({ action: 'chat.query' }),
    Workflow.aggregate([{ $group: { _id: null, total: { $sum: '$failedRuns' } } }]),
    Workflow.aggregate([{ $group: { _id: null, total: { $sum: '$successRuns' } } }]),
  ]);

  const successCount = successfulWorkflows[0]?.total || 0;
  const failedCount = failedWorkflows[0]?.total || 0;
  const totalRuns = successCount + failedCount;

  const result = {
    documents: { total: totalDocuments, processing: processingDocuments },
    users: { total: totalUsers, activeThisWeek: activeUsers },
    workflows: {
      total: totalWorkflows,
      successRate: totalRuns > 0 ? Math.round((successCount / totalRuns) * 100) : 0,
    },
    queries: { total: totalQueries },
  };

  await redis.set(cacheKey, result, 300);
  res.json(result);
});

// GET /api/analytics/documents — document stats over time + most searched
router.get('/documents', authenticate, async (req, res) => {
  const { days = 30 } = req.query;
  const since = new Date(Date.now() - parseInt(days) * 86400000);

  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    // Group categories
    const categoriesMap = {};
    const deptsMap = {};
    mockStore.documents.forEach(d => {
      categoriesMap[d.category] = (categoriesMap[d.category] || 0) + 1;
      if (d.department) deptsMap[d.department] = (deptsMap[d.department] || 0) + 1;
    });

    const byCategory = Object.entries(categoriesMap).map(([_id, count]) => ({ _id, count }));
    const byDepartment = Object.entries(deptsMap).map(([_id, count]) => ({ _id, count }));

    // Generate mock sparkline for uploads
    const uploadsByDay = [];
    for (let i = parseInt(days) - 1; i >= 0; i--) {
      const date = new Date(Date.now() - i * 86400000).toISOString().split('T')[0];
      uploadsByDay.push({ _id: date, count: Math.floor(Math.random() * 3) });
    }

    const mostSearched = [...mockStore.documents].sort((a,b) => b.searchCount - a.searchCount).slice(0, 10);

    return res.json({ uploadsByDay, mostSearched, byCategory, byDepartment });
  }

  const [uploadsByDay, mostSearched, byCategory, byDepartment] = await Promise.all([
    Document.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
        count: { $sum: 1 },
      }},
      { $sort: { _id: 1 } },
    ]),
    Document.find({ status: 'ready' })
      .sort({ searchCount: -1 })
      .limit(10)
      .select('title searchCount viewCount category department tags'),
    Document.aggregate([
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Document.aggregate([
      { $match: { department: { $ne: null } } },
      { $group: { _id: '$department', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
  ]);

  res.json({ uploadsByDay, mostSearched, byCategory, byDepartment });
});

// GET /api/analytics/workflows — workflow execution stats
router.get('/workflows', authenticate, async (req, res) => {
  const { days = 7 } = req.query;
  const since = new Date(Date.now() - parseInt(days) * 86400000);

  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    const stats = mockStore.workflows.map(w => ({
      name: w.name,
      category: w.category,
      totalRuns: w.totalRuns,
      successRuns: w.successRuns,
      failedRuns: w.failedRuns,
      lastRunStatus: w.lastRunStatus,
      lastRunAt: w.lastRunAt,
    }));
    return res.json({ workflowStats: stats, recentFailures: stats.filter(w => w.lastRunStatus === 'failed') });
  }

  const [workflowStats, recentFailures] = await Promise.all([
    Workflow.find()
      .select('name category totalRuns successRuns failedRuns lastRunAt lastRunStatus')
      .sort({ totalRuns: -1 }),
    Workflow.find({ lastRunStatus: 'failed', lastRunAt: { $gte: since } })
      .select('name lastRunAt lastRunStatus')
      .limit(10),
  ]);

  res.json({ workflowStats, recentFailures });
});

// GET /api/analytics/users — user activity
router.get('/users', authenticate, async (req, res) => {
  const { days = 30 } = req.query;

  if (process.env.DB_MODE === 'mock') {
    const loginsByDay = [];
    for (let i = parseInt(days) - 1; i >= 0; i--) {
      const date = new Date(Date.now() - i * 86400000).toISOString().split('T')[0];
      loginsByDay.push({ _id: date, count: Math.floor(Math.random() * 5) + 1 });
    }
    return res.json({ loginsByDay, activityByAction: [{ _id: 'chat.query', count: 42 }, { _id: 'document.uploaded', count: 3 }] });
  }

  const since = new Date(Date.now() - parseInt(days) * 86400000);

  const [loginsByDay, activityByAction] = await Promise.all([
    AuditLog.aggregate([
      { $match: { action: 'user.login', createdAt: { $gte: since } } },
      { $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
        count: { $sum: 1 },
      }},
      { $sort: { _id: 1 } },
    ]),
    AuditLog.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: '$action', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
  ]);

  res.json({ loginsByDay, activityByAction });
});

module.exports = router;
