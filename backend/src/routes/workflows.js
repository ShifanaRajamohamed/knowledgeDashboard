const express = require('express');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/rbac');
const Workflow = require('../models/Workflow');
const AuditLog = require('../models/AuditLog');
const n8nService = require('../services/n8nService');

const router = express.Router();

// GET /api/workflows — list all workflows
router.get('/', authenticate, async (req, res) => {
  const { category, isActive } = req.query;

  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    let list = [...mockStore.workflows];
    if (category) list = list.filter(w => w.category === category);
    if (isActive !== undefined) list = list.filter(w => w.isActive === (isActive === 'true'));
    return res.json(list);
  }

  const query = {};
  if (category) query.category = category;
  if (isActive !== undefined) query.isActive = isActive === 'true';

  const workflows = await Workflow.find(query)
    .populate('createdBy', 'name email')
    .sort({ createdAt: -1 });

  res.json(workflows);
});

// GET /api/workflows/monitor — execution stats for all workflows
router.get('/monitor', authenticate, async (req, res) => {
  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    // Map in-memory workouts to monitoring telemetry format
    return res.json({
      executions: mockStore.workflows.flatMap(w => (w.executions || []).map(ex => ({ ...ex, workflowName: w.name }))),
      workflows: mockStore.workflows
    });
  }

  try {
    const executions = await n8nService.getAllExecutions(100);
    const workflows = await Workflow.find().select('name category');
    res.json({ executions, workflows });
  } catch {
    // Fallback to MongoDB-stored executions if n8n unreachable
    const workflows = await Workflow.find()
      .select('name category totalRuns successRuns failedRuns lastRunAt lastRunStatus executions')
      .sort({ lastRunAt: -1 });
    res.json({ executions: [], workflows });
  }
});

// GET /api/workflows/:id
router.get('/:id', authenticate, async (req, res) => {
  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    const workflow = mockStore.workflows.find(w => w._id === req.params.id);
    if (!workflow) return res.status(404).json({ error: 'Workflow not found.' });
    return res.json(workflow);
  }

  const workflow = await Workflow.findById(req.params.id).populate('createdBy', 'name email');
  if (!workflow) return res.status(404).json({ error: 'Workflow not found.' });
  res.json(workflow);
});

// POST /api/workflows — create workflow (admin/manager only)
router.post('/', authenticate, authorize('admin', 'manager'), async (req, res) => {
  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    const workflow = {
      _id: req.body.webhookUrl || `wf-${Date.now()}`,
      name: req.body.name,
      description: req.body.description,
      category: req.body.category || 'custom',
      icon: req.body.icon || '⚙️',
      webhookUrl: req.body.webhookUrl,
      isActive: true,
      totalRuns: 0,
      successRuns: 0,
      failedRuns: 0,
      executions: [],
      createdBy: { _id: req.user._id, name: req.user.name, email: req.user.email },
    };
    mockStore.workflows.unshift(workflow);
    return res.status(201).json(workflow);
  }

  const workflow = await Workflow.create({
    ...req.body,
    createdBy: req.user._id,
  });

  await AuditLog.create({
    user: req.user._id,
    userEmail: req.user.email,
    action: 'workflow.created',
    resource: workflow._id.toString(),
    resourceType: 'workflow',
    details: { name: workflow.name },
  });

  res.status(201).json(workflow);
});

// POST /api/workflows/:id/trigger — trigger a workflow
router.post('/:id/trigger', authenticate, async (req, res) => {
  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    const workflow = mockStore.workflows.find(w => w._id === req.params.id);
    if (!workflow) return res.status(404).json({ error: 'Workflow not found.' });
    if (!workflow.isActive) return res.status(400).json({ error: 'Workflow is disabled.' });

    // Determine random success or fail for realistic logs
    const status = Math.random() > 0.05 ? 'success' : 'failed';
    const duration = Math.floor(Math.random() * 2500) + 100;
    
    workflow.totalRuns++;
    if (status === 'success') {
      workflow.successRuns++;
    } else {
      workflow.failedRuns++;
    }
    workflow.lastRunAt = new Date().toISOString();
    workflow.lastRunStatus = status;

    if (!workflow.executions) workflow.executions = [];
    const execution = {
      n8nExecutionId: `mock-exec-${Date.now()}`,
      status,
      startedAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      durationMs: duration,
      errorMessage: status === 'failed' ? 'Connection timed out to third-party provider (Mock API Error)' : undefined,
    };
    workflow.executions.push(execution);

    return res.json({ message: 'Workflow triggered in mock mode.', result: { success: status === 'success' }, status });
  }

  const workflow = await Workflow.findById(req.params.id);
  if (!workflow) return res.status(404).json({ error: 'Workflow not found.' });
  if (!workflow.isActive) return res.status(400).json({ error: 'Workflow is disabled.' });
  if (!workflow.webhookUrl) return res.status(400).json({ error: 'Workflow has no webhook URL configured.' });

  const payload = {
    triggeredBy: { id: req.user._id, name: req.user.name, email: req.user.email },
    timestamp: new Date().toISOString(),
    data: req.body.data || {},
  };

  let triggerResult;
  let executionStatus = 'running';

  try {
    triggerResult = await n8nService.triggerWebhook(workflow.webhookUrl, payload);
    executionStatus = 'success';
  } catch (err) {
    executionStatus = 'failed';
    triggerResult = { error: err.message };
  }

  // Record execution
  const execution = {
    status: executionStatus,
    startedAt: new Date(),
    finishedAt: new Date(),
    triggeredBy: req.user._id,
    inputData: payload,
    outputData: triggerResult,
  };

  await Workflow.findByIdAndUpdate(req.params.id, {
    $push: { executions: { $each: [execution], $slice: -100 } },
    $inc: {
      totalRuns: 1,
      successRuns: executionStatus === 'success' ? 1 : 0,
      failedRuns: executionStatus === 'failed' ? 1 : 0,
    },
    lastRunAt: new Date(),
    lastRunStatus: executionStatus,
  });

  await AuditLog.create({
    user: req.user._id,
    userEmail: req.user.email,
    action: 'workflow.triggered',
    resource: workflow._id.toString(),
    resourceType: 'workflow',
    details: { name: workflow.name, status: executionStatus },
    status: executionStatus === 'success' ? 'success' : 'failure',
  });

  res.json({ message: 'Workflow triggered.', result: triggerResult, status: executionStatus });
});

// PATCH /api/workflows/:id — update workflow
router.patch('/:id', authenticate, authorize('admin', 'manager'), async (req, res) => {
  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    const workflow = mockStore.workflows.find(w => w._id === req.params.id);
    if (!workflow) return res.status(404).json({ error: 'Workflow not found.' });
    Object.assign(workflow, req.body);
    return res.json(workflow);
  }

  const workflow = await Workflow.findByIdAndUpdate(req.params.id, req.body, { new: true });
  if (!workflow) return res.status(404).json({ error: 'Workflow not found.' });
  res.json(workflow);
});

// DELETE /api/workflows/:id
router.delete('/:id', authenticate, authorize('admin'), async (req, res) => {
  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    const index = mockStore.workflows.findIndex(w => w._id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Workflow not found.' });
    mockStore.workflows.splice(index, 1);
    return res.json({ message: 'Workflow deleted in mock mode.' });
  }

  const workflow = await Workflow.findByIdAndDelete(req.params.id);
  if (!workflow) return res.status(404).json({ error: 'Workflow not found.' });

  await AuditLog.create({
    user: req.user._id,
    userEmail: req.user.email,
    action: 'workflow.deleted',
    resource: req.params.id,
    resourceType: 'workflow',
    details: { name: workflow.name },
  });

  res.json({ message: 'Workflow deleted.' });
});

module.exports = router;

module.exports = router;
