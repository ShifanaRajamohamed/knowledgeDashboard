import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sidebar } from '../components/Sidebar';
import { TopBar } from '../components/TopBar';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

interface Overview {
  documents: { total: number; processing: number };
  users: { total: number; activeThisWeek: number };
  workflows: { total: number; successRate: number };
  queries: { total: number };
}

const RECENT_ACTIVITY = [
  { icon: '◈', text: 'Deployment Guide PDF uploaded', time: '2m ago', color: 'blue' },
  { icon: '✦', text: 'AI answered: "How to reset Redis?"', time: '8m ago', color: 'purple' },
  { icon: '◎', text: 'Weekly Report workflow triggered', time: '1h ago', color: 'green' },
  { icon: '◈', text: 'HR Policy 2025.docx processed', time: '3h ago', color: 'orange' },
  { icon: '◉', text: 'Invoice API workflow failed', time: '4h ago', color: 'danger' },
];

export default function Dashboard() {
  const { token, user } = useAuth();
  const navigate = useNavigate();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/analytics/overview', token)
      .then(setOverview)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [token]);

  const stats = [
    { label: 'Documents', value: overview?.documents.total ?? '—', icon: '◈', color: 'blue', sub: `${overview?.documents.processing ?? 0} processing` },
    { label: 'AI Queries', value: overview?.queries.total ?? '—', icon: '✦', color: 'purple', sub: 'total questions asked' },
    { label: 'Workflows', value: overview?.workflows.total ?? '—', icon: '◎', color: 'green', sub: `${overview?.workflows.successRate ?? 0}% success rate` },
    { label: 'Active Users', value: overview?.users.activeThisWeek ?? '—', icon: '◉', color: 'orange', sub: `${overview?.users.total ?? 0} total users` },
  ];

  const quickActions = [
    { icon: '↑', label: 'Upload Document', path: '/knowledge', color: 'var(--brand-500)' },
    { icon: '✦', label: 'Ask AI', path: '/assistant', color: '#8b5cf6' },
    { icon: '▶', label: 'Run Workflow', path: '/workflows', color: 'var(--success)' },
    { icon: '◆', label: 'View Analytics', path: '/analytics', color: 'var(--warning)' },
  ];

  return (
    <div className="app-layout">
      <Sidebar />
      <div className="main-content">
        <TopBar title="Dashboard" subtitle={`Welcome back, ${user?.name?.split(' ')[0] ?? 'there'} 👋`} />
        <div className="page-container">
          {/* KPI Stats */}
          <div className="stats-grid">
            {stats.map((s) => (
              <div key={s.label} className={`glass-card stat-card ${s.color}`}>
                <div className={`stat-icon ${s.color}`}>{s.icon}</div>
                <div className="stat-value">
                  {loading ? <span className="skeleton" style={{ display: 'inline-block', width: 60, height: 32 }} /> : s.value}
                </div>
                <div className="stat-label">{s.label}</div>
                <div className="text-xs text-muted">{s.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid-2" style={{ marginTop: '1.5rem' }}>
            {/* Quick Actions */}
            <div className="glass-card" style={{ padding: '1.5rem' }}>
              <h3 style={{ marginBottom: '1.25rem' }}>Quick Actions</h3>
              <div className="grid-2" style={{ gap: '0.75rem' }}>
                {quickActions.map(({ icon, label, path, color }) => (
                  <button
                    key={label}
                    className="btn btn-secondary"
                    style={{ flexDirection: 'column', gap: '0.5rem', padding: '1.25rem', height: 'auto', textAlign: 'center', justifyContent: 'center' }}
                    onClick={() => navigate(path)}
                  >
                    <span style={{ fontSize: '1.5rem', color }}>{icon}</span>
                    <span style={{ fontSize: '0.8125rem' }}>{label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Recent Activity */}
            <div className="glass-card" style={{ padding: '1.5rem' }}>
              <h3 style={{ marginBottom: '1.25rem' }}>Recent Activity</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
                {RECENT_ACTIVITY.map((item, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className={`stat-icon ${item.color}`} style={{ width: 32, height: 32, fontSize: '0.875rem', flexShrink: 0 }}>
                      {item.icon}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="text-sm truncate" style={{ color: 'var(--text-primary)' }}>{item.text}</div>
                      <div className="text-xs text-muted">{item.time}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* AI Assistant Promo */}
          <div className="glass-card animate-in" style={{
            marginTop: '1.5rem',
            padding: '2rem',
            background: 'linear-gradient(135deg, rgba(59,130,246,0.1), rgba(139,92,246,0.08))',
            border: '1px solid rgba(59,130,246,0.2)',
          }}>
            <div className="flex items-center justify-between" style={{ flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <h3 style={{ marginBottom: '0.5rem', fontSize: '1.125rem' }}>
                  ✦ &nbsp;Ask the AI Anything
                </h3>
                <p style={{ fontSize: '0.9375rem', maxWidth: 500 }}>
                  Search across all your company documents, get instant answers, and trigger automations — all from one place.
                </p>
              </div>
              <button
                className="btn btn-primary btn-lg"
                onClick={() => navigate('/assistant')}
              >
                Open AI Assistant →
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
