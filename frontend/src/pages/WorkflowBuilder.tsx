import { useState, useEffect } from 'react';
import { Sidebar } from '../components/Sidebar';
import { TopBar } from '../components/TopBar';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

interface Workflow {
  _id: string;
  name: string;
  description?: string;
  category: string;
  icon?: string;
  isActive: boolean;
  webhookUrl?: string;
  totalRuns: number;
  successRuns: number;
  failedRuns: number;
  lastRunAt?: string;
  lastRunStatus?: string;
  tags?: string[];
}

const CATEGORY_ICONS: Record<string, string> = {
  notification: '🔔', api: '🔌', database: '💾', report: '📊', maintenance: '⚙️', custom: '✦',
};

const TEMPLATES = [
  { name: 'Send Email Notification', description: 'Trigger an email to any team member or group', category: 'notification', icon: '📧', webhookUrl: 'send-email' },
  { name: 'Generate Weekly Report', description: 'Every Monday: compile stats, email team, archive logs', category: 'report', icon: '📊', webhookUrl: 'weekly-report' },
  { name: 'Reset Redis Cache', description: 'Call API → restart Redis → notify Slack', category: 'maintenance', icon: '⚡', webhookUrl: 'redis-reset' },
  { name: 'Generate API Key', description: 'Create key → log to DB → notify team', category: 'api', icon: '🔑', webhookUrl: 'api-key-gen' },
  { name: 'Slack Notification', description: 'Post a message to any Slack channel via webhook', category: 'notification', icon: '💬', webhookUrl: 'slack-notify' },
  { name: 'Database Backup', description: 'Backup MongoDB → upload to S3 → email report', category: 'database', icon: '💾', webhookUrl: 'db-backup' },
  { name: 'Deploy Pipeline', description: 'Trigger CI/CD pipeline and notify on completion', category: 'api', icon: '🚀', webhookUrl: 'deploy-pipeline' },
  { name: 'Cleanup Temp Files', description: 'Archive logs, remove temp data, free disk space', category: 'maintenance', icon: '🧹', webhookUrl: 'cleanup-temp' },
];

export default function WorkflowBuilder() {
  const { token, isManager } = useAuth();
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [loading, setLoading] = useState(true);
  const [triggering, setTriggering] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [activeTab, setActiveTab] = useState<'mine' | 'templates' | 'n8n'>('mine');
  const N8N_URL = import.meta.env.VITE_N8N_URL || 'http://localhost:5678';

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 4000); };

  useEffect(() => {
    api.get('/workflows', token)
      .then(setWorkflows)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [token]);

  const trigger = async (wf: Workflow) => {
    if (!wf.webhookUrl) { showToast('⚠ No webhook URL configured for this workflow.'); return; }
    setTriggering(wf._id);
    try {
      await api.post(`/workflows/${wf._id}/trigger`, {}, token);
      showToast(`✅ "${wf.name}" triggered successfully!`);
    } catch (err: any) {
      showToast(`⚠ ${err.message}`);
    } finally { setTriggering(null); }
  };

  const importTemplate = async (tpl: typeof TEMPLATES[0]) => {
    if (!isManager) { showToast('⚠ Managers and admins can create workflows.'); return; }
    try {
      const wf = await api.post('/workflows', {
        name: tpl.name,
        description: tpl.description,
        category: tpl.category,
        icon: tpl.icon,
        webhookUrl: tpl.webhookUrl,
        isActive: true,
        tags: [tpl.category],
      }, token);
      setWorkflows(w => [wf, ...w]);
      showToast(`✅ "${tpl.name}" added to your workflows!`);
      setActiveTab('mine');
    } catch (err: any) { showToast(`⚠ ${err.message}`); }
  };

  const toggle = async (wf: Workflow) => {
    try {
      const updated = await api.patch(`/workflows/${wf._id}`, { isActive: !wf.isActive }, token);
      setWorkflows(w => w.map(x => x._id === wf._id ? updated : x));
    } catch { }
  };

  return (
    <div className="app-layout">
      <Sidebar />
      <div className="main-content">
        <TopBar title="Workflow Builder" subtitle="Automate repetitive tasks with pre-built templates" />
        <div className="page-container">

          <div className="tabs" style={{ marginBottom: '1.5rem' }}>
            <button className={`tab ${activeTab === 'mine' ? 'active' : ''}`} onClick={() => setActiveTab('mine')}>My Workflows ({workflows.length})</button>
            <button className={`tab ${activeTab === 'templates' ? 'active' : ''}`} onClick={() => setActiveTab('templates')}>Templates</button>
            <button className={`tab ${activeTab === 'n8n' ? 'active' : ''}`} onClick={() => setActiveTab('n8n')}>n8n Editor ↗</button>
          </div>

          {activeTab === 'mine' && (
            <>
              {loading ? (
                <div className="grid-3">{[...Array(3)].map((_, i) => <div key={i} className="glass-card" style={{ height: 180 }} />)}</div>
              ) : workflows.length === 0 ? (
                <div className="empty-state">
                  <span className="empty-state-icon">◎</span>
                  <h3>No workflows yet</h3>
                  <p style={{ marginTop: '0.5rem' }}>Import a template to get started</p>
                  <button className="btn btn-primary" style={{ marginTop: '1.25rem' }} onClick={() => setActiveTab('templates')}>Browse Templates</button>
                </div>
              ) : (
                <div className="grid-3">
                  {workflows.map((wf) => (
                    <div key={wf._id} className="glass-card animate-in" style={{ padding: '1.5rem' }}>
                      <div className="flex justify-between items-center" style={{ marginBottom: '1rem' }}>
                        <div className="flex items-center gap-2">
                          <span style={{ fontSize: '1.5rem' }}>{wf.icon || CATEGORY_ICONS[wf.category] || '✦'}</span>
                          <span className={`badge ${wf.isActive ? 'badge-success' : 'badge-muted'}`}>{wf.isActive ? 'Active' : 'Disabled'}</span>
                        </div>
                        <button className="btn btn-ghost btn-sm" onClick={() => toggle(wf)}>
                          {wf.isActive ? 'Disable' : 'Enable'}
                        </button>
                      </div>

                      <h4 style={{ marginBottom: '0.375rem', color: 'var(--text-primary)' }}>{wf.name}</h4>
                      <p className="text-sm" style={{ marginBottom: '1rem' }}>{wf.description}</p>

                      <div className="flex gap-3" style={{ marginBottom: '1rem' }}>
                        <div className="text-center">
                          <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '1.125rem' }}>{wf.totalRuns}</div>
                          <div className="text-xs text-muted">Total</div>
                        </div>
                        <div className="text-center">
                          <div style={{ fontWeight: 700, color: 'var(--success)', fontSize: '1.125rem' }}>{wf.successRuns}</div>
                          <div className="text-xs text-muted">Success</div>
                        </div>
                        <div className="text-center">
                          <div style={{ fontWeight: 700, color: 'var(--danger)', fontSize: '1.125rem' }}>{wf.failedRuns}</div>
                          <div className="text-xs text-muted">Failed</div>
                        </div>
                      </div>

                      <button
                        id={`trigger-${wf._id}`}
                        className="btn btn-primary w-full"
                        style={{ justifyContent: 'center' }}
                        onClick={() => trigger(wf)}
                        disabled={!wf.isActive || triggering === wf._id}
                      >
                        {triggering === wf._id ? '⏳ Running...' : '▶ Run Now'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {activeTab === 'templates' && (
            <div className="grid-3">
              {TEMPLATES.map((tpl) => (
                <div key={tpl.name} className="glass-card animate-in" style={{ padding: '1.5rem' }}>
                  <div className="flex items-center gap-3" style={{ marginBottom: '1rem' }}>
                    <span style={{ fontSize: '2rem' }}>{tpl.icon}</span>
                    <span className="badge badge-blue">{tpl.category}</span>
                  </div>
                  <h4 style={{ marginBottom: '0.375rem', color: 'var(--text-primary)' }}>{tpl.name}</h4>
                  <p className="text-sm" style={{ marginBottom: '1.25rem' }}>{tpl.description}</p>
                  <button
                    className="btn btn-secondary w-full"
                    style={{ justifyContent: 'center' }}
                    onClick={() => importTemplate(tpl)}
                  >
                    + Import Template
                  </button>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'n8n' && (
            <div className="glass-card" style={{ padding: 0, overflow: 'hidden', borderRadius: 'var(--radius-xl)', height: '70vh' }}>
              <div style={{ padding: '1rem 1.5rem', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3>n8n Workflow Editor</h3>
                <a href={N8N_URL} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">Open in new tab ↗</a>
              </div>
              <iframe
                src={N8N_URL}
                style={{ width: '100%', height: 'calc(100% - 60px)', border: 'none' }}
                title="n8n Workflow Editor"
              />
            </div>
          )}
        </div>
      </div>

      {toast && (
        <div className="toast-container">
          <div className={`toast ${toast.startsWith('✅') ? 'success' : toast.startsWith('⚠') ? 'error' : 'info'}`}>{toast}</div>
        </div>
      )}
    </div>
  );
}
