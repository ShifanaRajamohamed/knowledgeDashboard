const mongoose = require('mongoose');

const workflowExecutionSchema = new mongoose.Schema({
  n8nExecutionId: String,
  status: {
    type: String,
    enum: ['running', 'success', 'failed', 'waiting'],
    default: 'running',
  },
  startedAt: { type: Date, default: Date.now },
  finishedAt: Date,
  durationMs: Number,
  triggeredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  errorMessage: String,
  inputData: mongoose.Schema.Types.Mixed,
  outputData: mongoose.Schema.Types.Mixed,
}, { _id: false });

const workflowSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  description: String,
  n8nWorkflowId: String,         // ID in n8n system
  webhookUrl: String,            // n8n webhook trigger URL
  category: {
    type: String,
    enum: ['notification', 'api', 'database', 'report', 'maintenance', 'custom'],
    default: 'custom',
  },
  icon: String,
  tags: [String],
  isActive: { type: Boolean, default: true },
  isScheduled: { type: Boolean, default: false },
  schedule: String,              // cron expression

  // Template config fields (user-configurable)
  configSchema: mongoose.Schema.Types.Mixed,
  defaultConfig: mongoose.Schema.Types.Mixed,

  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  executions: [workflowExecutionSchema],

  // Stats
  totalRuns: { type: Number, default: 0 },
  successRuns: { type: Number, default: 0 },
  failedRuns: { type: Number, default: 0 },
  lastRunAt: Date,
  lastRunStatus: String,
}, { timestamps: true });

module.exports = mongoose.model('Workflow', workflowSchema);
