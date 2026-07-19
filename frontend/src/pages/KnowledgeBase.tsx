import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Sidebar } from '../components/Sidebar';
import { TopBar } from '../components/TopBar';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

interface Document {
  _id: string;
  title: string;
  fileType: string;
  fileSize: number;
  status: 'processing' | 'ready' | 'failed';
  summary?: string;
  tags?: string[];
  department?: string;
  category?: string;
  searchCount: number;
  viewCount: number;
  createdAt: string;
  uploadedBy?: { name: string; email: string };
}

const FILE_ICONS: Record<string, string> = {
  pdf: '📄', docx: '📝', txt: '📃', md: '📋', xlsx: '📊',
};

const STATUS_MAP: Record<string, string> = {
  ready: 'badge-success', processing: 'badge-warning', failed: 'badge-danger',
};

export default function KnowledgeBase() {
  const { token } = useAuth();
  const [params] = useSearchParams();
  const [documents, setDocuments] = useState<Document[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(params.get('q') || '');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [selected, setSelected] = useState<Document | null>(null);
  const [toast, setToast] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3000); };

  const fetchDocs = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({ page: String(page), limit: '12' });
      if (search) q.set('search', search);
      if (category) q.set('category', category);
      const data = await api.get(`/documents?${q}`, token);
      setDocuments(data.documents);
      setTotal(data.pagination.total);
    } catch { } finally { setLoading(false); }
  }, [token, page, search, category]);

  useEffect(() => { fetchDocs(); }, [fetchDocs]);

  const uploadFile = async (file: File) => {
    setUploading(true);
    const form = new FormData();
    form.append('file', file);
    form.append('title', file.name.replace(/\.[^/.]+$/, ''));
    try {
      await api.upload('/documents/upload', form, token);
      showToast('✅ Document uploaded! AI is processing it...');
      fetchDocs();
    } catch (err: any) {
      showToast(`⚠ Upload failed: ${err.message}`);
    } finally { setUploading(false); }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) uploadFile(file);
  };

  const deleteDoc = async (id: string) => {
    if (!confirm('Delete this document? This will also remove its embeddings.')) return;
    try {
      await api.delete(`/documents/${id}`, token);
      showToast('🗑 Document deleted.');
      setSelected(null);
      fetchDocs();
    } catch (err: any) { showToast(`⚠ ${err.message}`); }
  };

  const formatSize = (b: number) => b > 1024*1024 ? `${(b/1024/1024).toFixed(1)} MB` : `${(b/1024).toFixed(0)} KB`;

  const CATEGORIES = ['', 'API Docs', 'SOP', 'Deployment Guide', 'HR Policy', 'Architecture', 'Database', 'Onboarding', 'Other'];

  return (
    <div className="app-layout">
      <Sidebar />
      <div className="main-content">
        <TopBar title="Knowledge Base" subtitle={`${total} documents indexed`} />
        <div className="page-container">

          {/* Upload Zone */}
          <div
            className={`upload-zone ${dragOver ? 'drag-over' : ''}`}
            style={{ marginBottom: '1.5rem' }}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => fileRef.current?.click()}
          >
            <span className="upload-zone-icon">{uploading ? '⏳' : '↑'}</span>
            <h3 style={{ marginBottom: '0.5rem' }}>
              {uploading ? 'Uploading...' : 'Drop files here or click to upload'}
            </h3>
            <p style={{ fontSize: '0.875rem' }}>Supports PDF, DOCX, TXT, MD, XLSX — up to 50 MB</p>
            <p style={{ fontSize: '0.8125rem', color: 'var(--brand-400)', marginTop: '0.5rem' }}>
              AI will auto-generate summary, tags & embeddings
            </p>
            <input
              ref={fileRef}
              id="doc-upload-input"
              type="file"
              accept=".pdf,.docx,.txt,.md,.xlsx"
              style={{ display: 'none' }}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadFile(f); }}
            />
          </div>

          {/* Filters */}
          <div className="flex gap-3 items-center" style={{ marginBottom: '1.25rem', flexWrap: 'wrap' }}>
            <div className="topbar-search" style={{ flex: 1, minWidth: 200 }}>
              <span style={{ color: 'var(--text-muted)' }}>⌕</span>
              <input
                id="doc-search"
                placeholder="Search documents..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                style={{ background: 'transparent', border: 'none', outline: 'none', color: 'var(--text-primary)', fontSize: '0.875rem', width: '100%' }}
              />
            </div>
            <select
              id="doc-category-filter"
              className="select"
              style={{ width: 180 }}
              value={category}
              onChange={(e) => { setCategory(e.target.value); setPage(1); }}
            >
              {CATEGORIES.map(c => <option key={c} value={c}>{c || 'All Categories'}</option>)}
            </select>
          </div>

          {/* Document Grid */}
          {loading ? (
            <div className="grid-3">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="glass-card" style={{ padding: '1.25rem', height: 160 }}>
                  <div className="skeleton" style={{ height: 20, width: '60%', marginBottom: '0.75rem' }} />
                  <div className="skeleton" style={{ height: 14, width: '90%', marginBottom: '0.5rem' }} />
                  <div className="skeleton" style={{ height: 14, width: '70%' }} />
                </div>
              ))}
            </div>
          ) : documents.length === 0 ? (
            <div className="empty-state">
              <span className="empty-state-icon">◈</span>
              <h3>No documents yet</h3>
              <p style={{ marginTop: '0.5rem' }}>Upload your first document to get started</p>
            </div>
          ) : (
            <div className="grid-3">
              {documents.map((doc) => (
                <div
                  key={doc._id}
                  className="glass-card animate-in"
                  style={{ padding: '1.25rem', cursor: 'pointer' }}
                  onClick={() => setSelected(doc)}
                >
                  <div className="flex items-center justify-between" style={{ marginBottom: '0.875rem' }}>
                    <span style={{ fontSize: '1.5rem' }}>{FILE_ICONS[doc.fileType] || '📄'}</span>
                    <span className={`badge ${STATUS_MAP[doc.status]}`}>{doc.status}</span>
                  </div>
                  <h4 className="truncate" style={{ marginBottom: '0.5rem', color: 'var(--text-primary)' }}>{doc.title}</h4>
                  {doc.summary && (
                    <p className="text-sm" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', marginBottom: '0.75rem' }}>
                      {doc.summary}
                    </p>
                  )}
                  {doc.tags && doc.tags.length > 0 && (
                    <div className="flex gap-1" style={{ flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                      {doc.tags.slice(0, 3).map(t => (
                        <span key={t} className="badge badge-muted">{t}</span>
                      ))}
                    </div>
                  )}
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-muted">{formatSize(doc.fileSize || 0)}</span>
                    <div className="flex gap-2">
                      <span className="text-xs text-muted">👁 {doc.viewCount}</span>
                      <span className="text-xs text-muted">⌕ {doc.searchCount}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Pagination */}
          {total > 12 && (
            <div className="flex justify-between items-center" style={{ marginTop: '1.5rem' }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setPage(p => p - 1)} disabled={page === 1}>← Prev</button>
              <span className="text-sm text-muted">Page {page} of {Math.ceil(total / 12)}</span>
              <button className="btn btn-secondary btn-sm" onClick={() => setPage(p => p + 1)} disabled={page >= Math.ceil(total / 12)}>Next →</button>
            </div>
          )}
        </div>
      </div>

      {/* Document Detail Panel */}
      {selected && (
        <div className="modal-overlay" onClick={() => setSelected(null)}>
          <div className="modal" style={{ maxWidth: 600 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="flex items-center gap-3">
                <span style={{ fontSize: '2rem' }}>{FILE_ICONS[selected.fileType] || '📄'}</span>
                <div>
                  <h3>{selected.title}</h3>
                  <span className={`badge ${STATUS_MAP[selected.status]}`}>{selected.status}</span>
                </div>
              </div>
              <button className="btn btn-ghost btn-icon" onClick={() => setSelected(null)}>✕</button>
            </div>

            {selected.summary && (
              <div style={{ marginBottom: '1.25rem' }}>
                <div className="form-label" style={{ marginBottom: '0.5rem' }}>AI Summary</div>
                <p style={{ fontSize: '0.9375rem', lineHeight: 1.7 }}>{selected.summary}</p>
              </div>
            )}

            <div className="grid-2" style={{ marginBottom: '1.25rem' }}>
              <div><div className="form-label">Department</div><div className="text-sm">{selected.department || '—'}</div></div>
              <div><div className="form-label">Category</div><div className="text-sm">{selected.category || '—'}</div></div>
              <div><div className="form-label">Views</div><div className="text-sm">{selected.viewCount}</div></div>
              <div><div className="form-label">Searches</div><div className="text-sm">{selected.searchCount}</div></div>
            </div>

            {selected.tags && selected.tags.length > 0 && (
              <div style={{ marginBottom: '1.25rem' }}>
                <div className="form-label" style={{ marginBottom: '0.5rem' }}>Tags</div>
                <div className="flex gap-2" style={{ flexWrap: 'wrap' }}>
                  {selected.tags.map(t => <span key={t} className="badge badge-blue">{t}</span>)}
                </div>
              </div>
            )}

            <div className="flex gap-3">
              <button className="btn btn-danger" onClick={() => deleteDoc(selected._id)}>🗑 Delete</button>
              <button className="btn btn-secondary" onClick={() => setSelected(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="toast-container">
          <div className={`toast ${toast.startsWith('✅') ? 'success' : toast.startsWith('⚠') ? 'error' : 'info'}`}>
            {toast}
          </div>
        </div>
      )}
    </div>
  );
}
