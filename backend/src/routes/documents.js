const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const Document = require('../models/Document');
const AuditLog = require('../models/AuditLog');
const { authenticate } = require('../middleware/auth');
const aiService = require('../services/aiService');
const redis = require('../services/redisService');

const router = express.Router();

// ── Multer Configuration ──────────────────────────────────────
const UPLOADS_DIR = path.join(__dirname, '../../uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: UPLOADS_DIR,
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB
  fileFilter: (req, file, cb) => {
    const allowed = ['.pdf', '.docx', '.txt', '.md', '.xlsx'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) cb(null, true);
    else cb(new Error('Unsupported file type. Allowed: PDF, DOCX, TXT, MD, XLSX'));
  },
});

// POST /api/documents/upload
router.post('/upload', authenticate, upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file provided.' });

  const { title, department, category } = req.body;
  const ext = path.extname(req.file.originalname).replace('.', '').toLowerCase();

  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    const doc = {
      _id: `doc-${Date.now()}`,
      title: title || req.file.originalname,
      originalName: req.file.originalname,
      fileName: req.file.filename,
      filePath: req.file.path,
      fileType: ext,
      fileSize: req.file.size,
      mimeType: req.file.mimetype,
      department: department || 'Other',
      category: category || 'Other',
      status: 'ready',
      summary: `AI Mock Summary for ${title || req.file.originalname}. This document contains guidelines, processes and reference materials matching typical department scopes.`,
      tags: ['ai', 'mock', ext],
      viewCount: 0,
      searchCount: 0,
      uploadedBy: { _id: req.user._id, name: req.user.name, email: req.user.email },
      createdAt: new Date().toISOString(),
    };
    mockStore.documents.unshift(doc);
    return res.status(201).json({ message: 'Document uploaded and processed in mock mode.', document: doc });
  }

  const doc = await Document.create({
    title: title || req.file.originalname,
    originalName: req.file.originalname,
    fileName: req.file.filename,
    filePath: req.file.path,
    fileType: ext,
    fileSize: req.file.size,
    mimeType: req.file.mimetype,
    department,
    category: category || 'Other',
    status: 'processing',
    uploadedBy: req.user._id,
  });

  await AuditLog.create({
    user: req.user._id,
    userEmail: req.user.email,
    action: 'document.uploaded',
    resource: doc._id.toString(),
    resourceType: 'document',
    details: { title: doc.title, fileType: ext },
    ipAddress: req.ip,
  });

  // Trigger AI ingestion asynchronously
  aiService.ingestDocument(req.file.path, doc._id.toString(), {
    title: doc.title,
    department,
    category,
  }).then(async (aiResult) => {
    await Document.findByIdAndUpdate(doc._id, {
      status: 'ready',
      summary: aiResult.summary,
      tags: aiResult.tags,
      department: aiResult.department || department,
      keyTopics: aiResult.key_topics,
      chunkCount: aiResult.chunk_count,
    });
    await redis.flush('docs:*');
  }).catch(async (err) => {
    await Document.findByIdAndUpdate(doc._id, {
      status: 'failed',
      processingError: err.message,
    });
  });

  res.status(201).json({ message: 'Document uploaded and processing...', document: doc });
});

// GET /api/documents
router.get('/', authenticate, async (req, res) => {
  const { page = 1, limit = 20, search, department, category, status } = req.query;
  const skip = (parseInt(page) - 1) * parseInt(limit);

  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    let list = [...mockStore.documents];

    if (search) {
      const q = String(search).toLowerCase();
      list = list.filter(d => d.title.toLowerCase().includes(q) || (d.summary && d.summary.toLowerCase().includes(q)));
    }
    if (department) list = list.filter(d => d.department === department);
    if (category) list = list.filter(d => d.category === category);

    const total = list.length;
    const paginated = list.slice(skip, skip + parseInt(limit));

    return res.json({
      documents: paginated,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit)),
      }
    });
  }

  const query = {};
  if (search) query.$text = { $search: search };
  if (department) query.department = department;
  if (category) query.category = category;
  if (status) query.status = status;

  const cacheKey = `docs:${JSON.stringify(query)}:${page}:${limit}`;
  const cached = await redis.get(cacheKey);
  if (cached) return res.json(cached);

  const [documents, total] = await Promise.all([
    Document.find(query)
      .populate('uploadedBy', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit)),
    Document.countDocuments(query),
  ]);

  const result = {
    documents,
    pagination: {
      total,
      page: parseInt(page),
      limit: parseInt(limit),
      pages: Math.ceil(total / parseInt(limit)),
    },
  };

  await redis.set(cacheKey, result, 300); // 5-minute cache
  res.json(result);
});

// GET /api/documents/:id
router.get('/:id', authenticate, async (req, res) => {
  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    const doc = mockStore.documents.find(d => d._id === req.params.id);
    if (!doc) return res.status(404).json({ error: 'Document not found.' });
    doc.viewCount++;
    return res.json(doc);
  }

  const doc = await Document.findById(req.params.id).populate('uploadedBy', 'name email');
  if (!doc) return res.status(404).json({ error: 'Document not found.' });

  await Document.findByIdAndUpdate(req.params.id, { $inc: { viewCount: 1 } });

  await AuditLog.create({
    user: req.user._id,
    userEmail: req.user.email,
    action: 'document.viewed',
    resource: doc._id.toString(),
    resourceType: 'document',
  });

  res.json(doc);
});

// DELETE /api/documents/:id
router.delete('/:id', authenticate, async (req, res) => {
  if (process.env.DB_MODE === 'mock') {
    const mockStore = require('../utils/mockStore');
    const index = mockStore.documents.findIndex(d => d._id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Document not found.' });
    mockStore.documents.splice(index, 1);
    return res.json({ message: 'Document deleted successfully in mock mode.' });
  }

  const doc = await Document.findById(req.params.id);
  if (!doc) return res.status(404).json({ error: 'Document not found.' });

  // Only uploader or admin can delete
  if (doc.uploadedBy.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Not authorized to delete this document.' });
  }

  // Remove file from disk
  if (fs.existsSync(doc.filePath)) fs.unlinkSync(doc.filePath);

  // Remove embeddings from ChromaDB
  await aiService.deleteDocumentEmbeddings(doc._id.toString()).catch(() => {});

  await Document.findByIdAndDelete(req.params.id);
  await redis.flush('docs:*');

  await AuditLog.create({
    user: req.user._id,
    userEmail: req.user.email,
    action: 'document.deleted',
    resource: doc._id.toString(),
    resourceType: 'document',
    details: { title: doc.title },
  });

  res.json({ message: 'Document deleted successfully.' });
});

module.exports = router;
