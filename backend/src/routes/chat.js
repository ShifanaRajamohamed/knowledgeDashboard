const express = require('express');
const { authenticate } = require('../middleware/auth');
const aiService = require('../services/aiService');
const redis = require('../services/redisService');
const AuditLog = require('../models/AuditLog');
const Document = require('../models/Document');

const router = express.Router();

// In-memory conversation store (use Redis in production for multi-instance)
const conversations = new Map();

// POST /api/chat/query
router.post('/query', authenticate, async (req, res) => {
  const { question, conversationId } = req.body;
  if (!question?.trim()) return res.status(400).json({ error: 'Question is required.' });

  const convId = conversationId || `${req.user._id}-${Date.now()}`;
  const history = conversations.get(convId) || [];

  if (process.env.DB_MODE === 'mock') {
    const qLower = question.toLowerCase();
    let answer = "I'm currently running in standalone local mock mode. Please try asking about 'deploy microservice', 'reset redis', or 'generate api key' to see context-aware answers and trigger suggested automations!";
    let sources = [];
    let suggestedWorkflows = [];

    if (qLower.includes('deploy')) {
      answer = "To deploy a microservice at ABC Technologies, you should follow the standard Kubernetes Deployment SOP:\n\n1. Build your Docker image using the Docker Guide: `docker build -t microservice-name:latest .`\n2. Push the image to the private registry.\n3. Configure your Kubernetes manifest YAML file.\n4. Apply the configuration: `kubectl apply -f deployment.yaml`.\n5. Verify rollout status using `kubectl rollout status`.\n\n⚡ Action: You can trigger the automated deployment pipeline directly using the button below.";
      sources = [{ document_id: 'doc-1', title: 'Kubernetes Deployment SOP' }];
      suggestedWorkflows = [{ id: 'deploy-pipeline', name: 'Run Deployment Pipeline', icon: '🚀' }];
    } else if (qLower.includes('redis')) {
      answer = "According to the Redis Reset SOP, if you encounter memory exhaustion or connection pool issues, you can reset the Redis cache safely:\n\n1. Connect to the server host.\n2. Run `redis-cli flushall` to clear the cache.\n3. Verify memory usage returns to base levels.\n\n⚡ Action: You can perform this reset automatically by triggering the Redis Reset workflow below.";
      sources = [{ document_id: 'doc-2', title: 'Redis Reset SOP' }];
      suggestedWorkflows = [{ id: 'redis-reset', name: 'Reset Redis Cache', icon: '⚡' }];
    } else if (qLower.includes('api key')) {
      answer = "To generate a new API key for the CRM API integration:\n\n1. Authenticate with the Developer Portal.\n2. Navigate to API Keys section.\n3. Select your application scope and click 'Generate'.\n\n⚡ Action: You can automatically generate a secure API key using the template below.";
      sources = [{ document_id: 'doc-3', title: 'CRM API Reference' }];
      suggestedWorkflows = [{ id: 'api-key-gen', name: 'Generate API Key', icon: '🔑' }];
    }

    history.push({ role: 'user', content: question });
    history.push({ role: 'assistant', content: answer });
    conversations.set(convId, history);

    return res.json({
      conversationId: convId,
      question,
      answer,
      sources,
      suggestedWorkflows,
      relatedDocuments: [],
    });
  }

  // Check cache (skip for personalized questions)
  const cacheKey = `chat:${question.trim().toLowerCase().slice(0, 100)}`;
  const cached = await redis.get(cacheKey);

  let result;
  if (cached && history.length === 0) {
    result = { ...cached, cached: true };
  } else {
    result = await aiService.queryAI(question, req.user._id.toString(), history);

    // Cache generic questions (no conversation context) for 30 min
    if (history.length === 0) {
      await redis.set(cacheKey, result, 1800);
    }
  }

  // Update conversation history
  history.push({ role: 'user', content: question });
  history.push({ role: 'assistant', content: result.answer });
  if (history.length > 20) history.splice(0, 2); // keep last 10 turns
  conversations.set(convId, history);

  // Track document search counts
  if (result.source_documents?.length > 0) {
    const docIds = result.source_documents.map((d) => d.document_id).filter(Boolean);
    if (docIds.length > 0) {
      await Document.updateMany(
        { _id: { $in: docIds } },
        { $inc: { searchCount: 1 } }
      );
    }
  }

  await AuditLog.create({
    user: req.user._id,
    userEmail: req.user.email,
    action: 'chat.query',
    details: { question: question.slice(0, 200) },
    ipAddress: req.ip,
  });

  res.json({
    conversationId: convId,
    question,
    answer: result.answer,
    sources: result.source_documents || [],
    suggestedWorkflows: result.suggested_workflows || [],
    relatedDocuments: result.related_documents || [],
  });
});

// GET /api/chat/history/:conversationId
router.get('/history/:conversationId', authenticate, (req, res) => {
  const history = conversations.get(req.params.conversationId) || [];
  res.json({ conversationId: req.params.conversationId, messages: history });
});

// DELETE /api/chat/history/:conversationId
router.delete('/history/:conversationId', authenticate, (req, res) => {
  conversations.delete(req.params.conversationId);
  res.json({ message: 'Conversation cleared.' });
});

module.exports = router;
