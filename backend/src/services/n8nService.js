const fetch = require('node-fetch');
const logger = require('../utils/logger');

const N8N_BASE_URL = process.env.N8N_BASE_URL || 'http://localhost:5678';
const N8N_API_KEY = process.env.N8N_API_KEY;

const n8nHeaders = () => ({
  'Content-Type': 'application/json',
  ...(N8N_API_KEY ? { 'X-N8N-API-KEY': N8N_API_KEY } : {}),
});

/**
 * Get all workflows from n8n
 */
const getWorkflows = async () => {
  const response = await fetch(`${N8N_BASE_URL}/api/v1/workflows`, {
    headers: n8nHeaders(),
  });
  if (!response.ok) throw new Error('Failed to fetch n8n workflows');
  const data = await response.json();
  return data.data || [];
};

/**
 * Trigger a workflow via webhook URL
 */
const triggerWebhook = async (webhookPath, payload = {}) => {
  const url = `${N8N_BASE_URL}/webhook/${webhookPath}`;
  logger.info(`Triggering n8n webhook: ${url}`);

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Webhook trigger failed: ${err}`);
  }

  return response.json().catch(() => ({ status: 'triggered' }));
};

/**
 * Get recent executions for a workflow
 */
const getExecutions = async (workflowId, limit = 20) => {
  const url = `${N8N_BASE_URL}/api/v1/executions?workflowId=${workflowId}&limit=${limit}`;
  const response = await fetch(url, { headers: n8nHeaders() });
  if (!response.ok) return [];
  const data = await response.json();
  return data.data || [];
};

/**
 * Get all executions across all workflows
 */
const getAllExecutions = async (limit = 50) => {
  const url = `${N8N_BASE_URL}/api/v1/executions?limit=${limit}`;
  const response = await fetch(url, { headers: n8nHeaders() });
  if (!response.ok) return [];
  const data = await response.json();
  return data.data || [];
};

module.exports = { getWorkflows, triggerWebhook, getExecutions, getAllExecutions };
