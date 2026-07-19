const fetch = require('node-fetch');
const FormData = require('form-data');
const fs = require('fs');
const logger = require('../utils/logger');

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

/**
 * Send a document file to the AI service for ingestion + embedding
 */
const ingestDocument = async (filePath, documentId, metadata = {}) => {
  const form = new FormData();
  form.append('file', fs.createReadStream(filePath));
  form.append('document_id', documentId);
  form.append('metadata', JSON.stringify(metadata));

  const response = await fetch(`${AI_SERVICE_URL}/ingest`, {
    method: 'POST',
    body: form,
    headers: form.getHeaders(),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`AI ingest failed: ${err}`);
  }

  return response.json();
};

/**
 * Query the AI with a user question using RAG
 */
const queryAI = async (question, userId, conversationHistory = []) => {
  const response = await fetch(`${AI_SERVICE_URL}/query`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question,
      user_id: userId,
      conversation_history: conversationHistory,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`AI query failed: ${err}`);
  }

  return response.json();
};

/**
 * Get document recommendations based on a document ID
 */
const getRelatedDocuments = async (documentId, limit = 5) => {
  const response = await fetch(
    `${AI_SERVICE_URL}/related/${documentId}?limit=${limit}`
  );
  if (!response.ok) return [];
  return response.json();
};

/**
 * Delete document embeddings from vector store
 */
const deleteDocumentEmbeddings = async (documentId) => {
  const response = await fetch(`${AI_SERVICE_URL}/documents/${documentId}`, {
    method: 'DELETE',
  });
  return response.ok;
};

module.exports = {
  ingestDocument,
  queryAI,
  getRelatedDocuments,
  deleteDocumentEmbeddings,
};
