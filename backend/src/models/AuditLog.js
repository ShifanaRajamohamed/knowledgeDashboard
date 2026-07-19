const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  userEmail: String, // Denormalized for log retention after user deletion
  action: {
    type: String,
    required: true,
    enum: [
      'user.login', 'user.logout', 'user.register',
      'user.created', 'user.updated', 'user.deactivated',
      'document.uploaded', 'document.deleted', 'document.viewed',
      'chat.query',
      'workflow.triggered', 'workflow.created', 'workflow.deleted',
      'admin.role_changed', 'admin.permission_changed',
    ],
  },
  resource: String,        // e.g. document ID, user ID, workflow ID
  resourceType: String,    // 'document' | 'user' | 'workflow'
  details: mongoose.Schema.Types.Mixed,
  ipAddress: String,
  userAgent: String,
  status: {
    type: String,
    enum: ['success', 'failure'],
    default: 'success',
  },
}, { timestamps: true });

auditLogSchema.index({ user: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
auditLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
