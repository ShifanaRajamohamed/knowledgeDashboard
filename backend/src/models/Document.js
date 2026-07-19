const mongoose = require('mongoose');

const documentSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
  },
  originalName: String,
  fileName: String,
  filePath: String,
  fileType: {
    type: String,
    enum: ['pdf', 'docx', 'txt', 'md', 'xlsx'],
  },
  fileSize: Number, // in bytes
  mimeType: String,

  // AI-generated metadata
  summary: String,
  tags: [String],
  department: String,
  category: {
    type: String,
    enum: ['API Docs', 'SOP', 'Deployment Guide', 'HR Policy', 'Architecture', 'Database', 'Onboarding', 'Other'],
    default: 'Other',
  },
  keyTopics: [String],

  // Processing status
  status: {
    type: String,
    enum: ['processing', 'ready', 'failed'],
    default: 'processing',
  },
  processingError: String,

  // Vector DB reference
  chromaCollectionId: String,
  chunkCount: { type: Number, default: 0 },

  // Upload metadata
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },

  // Analytics
  viewCount: { type: Number, default: 0 },
  searchCount: { type: Number, default: 0 },
}, { timestamps: true });

documentSchema.index({ title: 'text', tags: 'text', summary: 'text' });
documentSchema.index({ department: 1, category: 1, status: 1 });

module.exports = mongoose.model('Document', documentSchema);
