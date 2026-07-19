import { useState, useEffect, useCallback } from 'react';
import { Sidebar } from '../components/Sidebar';
import { TopBar } from '../components/TopBar';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

interface WorkflowStat {
  _id: string;
  name: string;
  category: string;
  totalRuns: number;
  successRuns: number;
  failedRuns: number;
  lastRunAt?: string;
  lastRunStatus?: string;
  executions?: Array<{
    status: string;
    startedAt: string;
    finishedAt?: string;
    durationMs?: number;
    errorMessage?: string;
  }>;
}

const STATUS_BADGE: Record<string, string> = {
  success: 'badge-success', failed: 'badge-danger', running: 'badge-info', waiting: 'badge-warning',
};

const fmtDate = (d?: string) => d ? new Date(d).toLocaleString() : '—';
const fmtDuration = (ms?: number) => {
  if (!ms) return '—';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
};

export default function WorkflowMonitor() {
  const { token } = useAuth();
  const [workflows, setWorkflows] = useState<WorkflowStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<WorkflowStat | null>(null);
  const [filter, setFilter] = useState<'all' | 'success' | 'failed'>('all');
  const [autoRefresh, setAutoRefresh] = useState(true);

  const fetch = useCallback(async () => {
    try {
      const data = await api.get('/workflows', token);
      setWorkflows(data);
    } catch {} finally { setLoading(false); }
  }, [token]);

  useEffect(() => { fetch(); }, [fetch]);
  useEffect(() => {
    if (!autoRefresh) return;
    const id = setInterval(fetch, 15000);
    return () => clearInterval(id);
  }, [autoRefresh, fetch]);

  const filtered = workflows.filter(w => {
    if (filter === 'success') return w.lastRunStatus === 'success';
    if (filter === 'failed') return w.lastRunStatus === 'failed';
    return true;
  });

  const totalRuns = workflows.reduce((a, w) => a + w.totalRuns, 0);
  const totalFailed = workflows.reduce((a, w) => a + w.failedRuns, 0);
  const successRate = totalRuns > 0 ? Math.round(((totalRuns - totalFailed) / totalRuns) * 100) : 0;
  const runningNow = workflows.filter(w => w.lastRunStatus === 'running').length;

  return (
    <div className="app-layout">
      <Sidebar />
      <div className="main-content">
        <TopBar title="Workflow Monitor" subtitle="Real-time execution tracking" />
        <div className="page-container">

          {/* Summary Stats */}
          <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)', marginBottom: '1.5rem' }}>
            {[
              { label: 'Total Runs', value: totalRuns, icon: '◎', color: 'blue' },
              { label: 'Success Rate', value: `${successRate}%`, icon: '✓', color: 'green' },
              { label: 'Failed', value: totalFailed, icon: '✕', color: 'orange' },
              { label: 'Running Now', value: runningNow, icon: '⟳', color: 'purple' },
            ].map(s => (
              <div key={s.label} className={`glass-card stat-card ${s.color}`}>
                <div className={`stat-icon ${s.color}`}>{s.icon}</div>
                <div className="stat-value">{s.value}</div>
                <div className="stat-label">{s.label}</div>
              </div>
            ))}
          </div>

          {/* Controls */}
          <div className="flex justify-between items-center" style={{ marginBottom: '1.25rem' }}>
            <div className="tabs">
              <button className={`tab ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>All</button>
              <button className={`tab ${filter === 'success' ? 'active' : ''}`} onClick={() => setFilter('success')}>Success</button>
              <button className={`tab ${filter === 'failed' ? 'active' : ''}`} onClick={() => setFilter('failed')}>Failed</button>
            </div>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-sm" style={{ color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <input type="checkbox" checked={autoRefresh} onChange={e => setAutoRefresh(e.target.checked)} />
                Auto-refresh (15s)
              </label>
              <button className="btn btn-secondary btn-sm" onClick={fetch}>⟳ Refresh</button>
            </div>
          </div>

          {/* Table */}
          <div className="glass-card">
            <div className="table-wrapper" style={{ border: 'none' }}>
              <table>
                <thead>
                  <tr>
                    <th>Workflow</th>
                    <th>Category</th>
                    <th>Status</th>
                    <th>Total Runs</th>
                    <th>Success</th>
                    <th>Failed</th>
                    <th>Last Run</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    [...Array(5)].map((_, i) => (
                      <tr key={i}>
                        {[...Array(8)].map((_, j) => (
                          <td key={j}><div className="skeleton" style={{ height: 16, width: '80%' }} /></td>
                        ))}
                      </tr>
                    ))
                  ) : filtered.length === 0 ? (
                    <tr><td colSpan={8} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>No workflows found</td></tr>
                  ) : (
                    filtered.map((wf) => (
                      <tr key={wf._id}>
                        <td style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{wf.name}</td>
                        <td><span className="badge badge-blue">{wf.category}</span></td>
                        <td>
                          {wf.lastRunStatus ? (
                            <span className={`badge ${STATUS_BADGE[wf.lastRunStatus] || 'badge-muted'}`}>
                              {wf.lastRunStatus === 'running' && '⟳ '}
                              {wf.lastRunStatus}
                            </span>
                          ) : <span className="text-muted">—</span>}
                        </td>
                        <td>{wf.totalRuns}</td>
                        <td style={{ color: 'var(--success)' }}>{wf.successRuns}</td>
                        <td style={{ color: wf.failedRuns > 0 ? 'var(--danger)' : 'var(--text-muted)' }}>{wf.failedRuns}</td>
                        <td className="text-xs">{fmtDate(wf.lastRunAt)}</td>
                        <td>
                          <button className="btn btn-ghost btn-sm" onClick={() => setSelected(wf)}>View History</button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Execution History Modal */}
      {selected && (
        <div className="modal-overlay" onClick={() => setSelected(null)}>
          <div className="modal" style={{ maxWidth: 680 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Execution History — {selected.name}</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setSelected(null)}>✕</button>
            </div>
            {!selected.executions || selected.executions.length === 0 ? (
              <div className="empty-state" style={{ padding: '2rem' }}>
                <p>No execution history available.</p>
              </div>
            ) : (
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr><th>Status</th><th>Started</th><th>Duration</th><th>Error</th></tr>
                  </thead>
                  <tbody>
                    {[...selected.executions].reverse().slice(0, 20).map((ex, i) => (
                      <tr key={i}>
                        <td><span className={`badge ${STATUS_BADGE[ex.status] || 'badge-muted'}`}>{ex.status}</span></td>
                        <td className="text-xs">{fmtDate(ex.startedAt)}</td>
                        <td className="text-xs">{fmtDuration(ex.durationMs)}</td>
                        <td className="text-xs" style={{ color: 'var(--danger)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ex.errorMessage || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
