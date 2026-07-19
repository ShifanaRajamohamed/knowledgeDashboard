import { useState, useEffect } from 'react';
import { Sidebar } from '../components/Sidebar';
import { TopBar } from '../components/TopBar';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

interface DocStats {
  uploadsByDay: { _id: string; count: number }[];
  mostSearched: { title: string; searchCount: number; viewCount: number; category: string; department?: string }[];
  byCategory: { _id: string; count: number }[];
  byDepartment: { _id: string; count: number }[];
}

interface WfStats {
  workflowStats: { name: string; totalRuns: number; successRuns: number; failedRuns: number; lastRunStatus?: string }[];
}

interface Overview {
  documents: { total: number; processing: number };
  users: { total: number; activeThisWeek: number };
  workflows: { total: number; successRate: number };
  queries: { total: number };
}

const BAR_COLORS = ['var(--brand-500)', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#6366f1', '#ec4899'];

function MiniBar({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = max > 0 ? (value / max) * 100 : 0;
  return (
    <div style={{ height: 6, background: 'rgba(255,255,255,0.06)', borderRadius: 3, overflow: 'hidden', flex: 1 }}>
      <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 3, transition: 'width 0.8s ease' }} />
    </div>
  );
}

export default function Analytics() {
  const { token } = useAuth();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [docStats, setDocStats] = useState<DocStats | null>(null);
  const [wfStats, setWfStats] = useState<WfStats | null>(null);
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get('/analytics/overview', token),
      api.get(`/analytics/documents?days=${days}`, token),
      api.get(`/analytics/workflows?days=${days}`, token),
    ]).then(([ov, ds, ws]) => {
      setOverview(ov);
      setDocStats(ds);
      setWfStats(ws);
    }).catch(() => {}).finally(() => setLoading(false));
  }, [token, days]);

  const maxSearched = Math.max(...(docStats?.mostSearched.map(d => d.searchCount) || [1]));
  const maxCat = Math.max(...(docStats?.byCategory.map(c => c.count) || [1]));
  const maxWf = Math.max(...(wfStats?.workflowStats.map(w => w.totalRuns) || [1]));

  // Simple sparkline from uploadsByDay
  const sparkData = docStats?.uploadsByDay || [];
  const sparkMax = Math.max(...sparkData.map(d => d.count), 1);

  return (
    <div className="app-layout">
      <Sidebar />
      <div className="main-content">
        <TopBar title="Analytics" subtitle="Platform usage insights and trends" />
        <div className="page-container">

          {/* Date Range */}
          <div className="flex justify-between items-center" style={{ marginBottom: '1.5rem' }}>
            <h2 style={{ fontSize: '1.25rem' }}>Overview</h2>
            <div className="tabs">
              {[7, 30, 90].map(d => (
                <button key={d} className={`tab ${days === d ? 'active' : ''}`} onClick={() => setDays(d)}>
                  {d}d
                </button>
              ))}
            </div>
          </div>

          {/* KPI Row */}
          <div className="stats-grid" style={{ marginBottom: '2rem' }}>
            {[
              { label: 'Documents', value: overview?.documents.total ?? '—', icon: '◈', color: 'blue' },
              { label: 'AI Queries', value: overview?.queries.total ?? '—', icon: '✦', color: 'purple' },
              { label: 'Active Users', value: overview?.users.activeThisWeek ?? '—', icon: '◉', color: 'green', sub: 'last 7 days' },
              { label: 'Workflow Success', value: overview ? `${overview.workflows.successRate}%` : '—', icon: '◎', color: 'orange' },
            ].map(s => (
              <div key={s.label} className={`glass-card stat-card ${s.color}`}>
                <div className={`stat-icon ${s.color}`}>{s.icon}</div>
                <div className="stat-value">{loading ? <span className="skeleton" style={{ display: 'inline-block', width: 50, height: 28 }} /> : s.value}</div>
                <div className="stat-label">{s.label}</div>
                {s.sub && <div className="text-xs text-muted">{s.sub}</div>}
              </div>
            ))}
          </div>

          <div className="grid-2" style={{ gap: '1.5rem', marginBottom: '1.5rem' }}>
            {/* Document Upload Trend */}
            <div className="glass-card" style={{ padding: '1.5rem' }}>
              <h3 style={{ marginBottom: '1.25rem' }}>Document Uploads — {days}d</h3>
              {sparkData.length === 0 ? (
                <div className="empty-state" style={{ padding: '2rem' }}><p>No upload data available.</p></div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 120, padding: '0.5rem 0' }}>
                  {sparkData.map((d, i) => {
                    const h = Math.max((d.count / sparkMax) * 100, 4);
                    return (
                      <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                        <div
                          title={`${d._id}: ${d.count} uploads`}
                          style={{
                            width: '100%',
                            height: `${h}%`,
                            background: 'var(--gradient-brand)',
                            borderRadius: '3px 3px 0 0',
                            transition: 'height 0.5s ease',
                            cursor: 'pointer',
                            opacity: 0.85,
                            minHeight: 4,
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="flex justify-between text-xs text-muted" style={{ marginTop: '0.5rem' }}>
                <span>{sparkData[0]?._id || ''}</span>
                <span>{sparkData[sparkData.length - 1]?._id || ''}</span>
              </div>
            </div>

            {/* Documents by Category */}
            <div className="glass-card" style={{ padding: '1.5rem' }}>
              <h3 style={{ marginBottom: '1.25rem' }}>Documents by Category</h3>
              {!docStats?.byCategory.length ? (
                <div className="empty-state" style={{ padding: '2rem' }}><p>No data yet.</p></div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {docStats.byCategory.slice(0, 7).map(({ _id, count }, i) => (
                    <div key={_id} className="flex items-center gap-3">
                      <div className="text-sm" style={{ width: 110, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{_id}</div>
                      <MiniBar value={count} max={maxCat} color={BAR_COLORS[i % BAR_COLORS.length]} />
                      <div className="text-sm" style={{ width: 24, textAlign: 'right', color: 'var(--text-primary)', fontWeight: 600 }}>{count}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid-2" style={{ gap: '1.5rem' }}>
            {/* Most Searched Documents */}
            <div className="glass-card" style={{ padding: '1.5rem' }}>
              <h3 style={{ marginBottom: '1.25rem' }}>Most Searched Documents</h3>
              {!docStats?.mostSearched.length ? (
                <div className="empty-state" style={{ padding: '2rem' }}><p>No search data yet.</p></div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {docStats.mostSearched.slice(0, 8).map((d, i) => (
                    <div key={d.title} className="flex items-center gap-3">
                      <div style={{
                        width: 24, height: 24, borderRadius: '50%',
                        background: `${BAR_COLORS[i % BAR_COLORS.length]}22`,
                        color: BAR_COLORS[i % BAR_COLORS.length],
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '0.75rem', fontWeight: 700, flexShrink: 0,
                      }}>{i + 1}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="text-sm truncate" style={{ color: 'var(--text-primary)' }}>{d.title}</div>
                        <div className="text-xs text-muted">{d.category}</div>
                      </div>
                      <MiniBar value={d.searchCount} max={maxSearched} color={BAR_COLORS[i % BAR_COLORS.length]} />
                      <div className="text-sm" style={{ width: 32, textAlign: 'right', color: 'var(--text-primary)', fontWeight: 700 }}>{d.searchCount}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Workflow Performance */}
            <div className="glass-card" style={{ padding: '1.5rem' }}>
              <h3 style={{ marginBottom: '1.25rem' }}>Workflow Performance</h3>
              {!wfStats?.workflowStats.length ? (
                <div className="empty-state" style={{ padding: '2rem' }}><p>No workflow data yet.</p></div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
                  {wfStats.workflowStats.slice(0, 7).map((w) => {
                    const sr = w.totalRuns > 0 ? Math.round((w.successRuns / w.totalRuns) * 100) : 0;
                    return (
                      <div key={w.name}>
                        <div className="flex justify-between items-center" style={{ marginBottom: '0.3rem' }}>
                          <span className="text-sm truncate" style={{ color: 'var(--text-primary)', flex: 1 }}>{w.name}</span>
                          <div className="flex items-center gap-2" style={{ flexShrink: 0 }}>
                            <span className="text-xs text-muted">{w.totalRuns} runs</span>
                            <span className="badge" style={{
                              background: sr >= 80 ? 'rgba(16,185,129,0.15)' : sr >= 50 ? 'rgba(245,158,11,0.15)' : 'rgba(239,68,68,0.15)',
                              color: sr >= 80 ? 'var(--success)' : sr >= 50 ? 'var(--warning)' : 'var(--danger)',
                              fontSize: '0.7rem',
                            }}>{sr}%</span>
                          </div>
                        </div>
                        <div className="progress-bar">
                          <div className="progress-fill" style={{
                            width: `${(w.totalRuns / maxWf) * 100}%`,
                            background: sr >= 80 ? 'var(--success)' : sr >= 50 ? 'var(--warning)' : 'var(--danger)',
                          }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
