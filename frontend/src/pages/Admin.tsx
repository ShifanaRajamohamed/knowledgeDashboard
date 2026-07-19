import { useState, useEffect, useCallback } from 'react';
import { Sidebar } from '../components/Sidebar';
import { TopBar } from '../components/TopBar';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

interface User {
  _id: string;
  name: string;
  email: string;
  role: string;
  department?: string;
  isActive: boolean;
  lastLogin?: string;
  createdAt: string;
}

interface AuditLog {
  _id: string;
  userEmail?: string;
  action: string;
  resource?: string;
  resourceType?: string;
  status: string;
  ipAddress?: string;
  createdAt: string;
  user?: { name: string; email: string };
}

const ROLE_OPTIONS = ['admin', 'manager', 'developer', 'employee'];
const ROLE_BADGE: Record<string, string> = {
  admin: 'badge-danger', manager: 'badge-warning', developer: 'badge-info', employee: 'badge-muted',
};

const fmtDate = (d?: string) => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

export default function Admin() {
  const { token, user: me } = useAuth();
  const [activeTab, setActiveTab] = useState<'users' | 'audit'>('users');
  const [users, setUsers] = useState<User[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [totalUsers, setTotalUsers] = useState(0);
  const [totalLogs, setTotalLogs] = useState(0);
  const [toast, setToast] = useState('');
  const [loading, setLoading] = useState(true);
  const [showInvite, setShowInvite] = useState(false);
  const [inviteForm, setInviteForm] = useState({ name: '', email: '', password: '', role: 'employee', department: '' });

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3500); };

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    const q = new URLSearchParams({ limit: '50' });
    if (search) q.set('search', search);
    if (roleFilter) q.set('role', roleFilter);
    try {
      const data = await api.get(`/admin/users?${q}`, token);
      setUsers(data.users);
      setTotalUsers(data.pagination.total);
    } catch {} finally { setLoading(false); }
  }, [token, search, roleFilter]);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get('/admin/audit-logs?limit=50', token);
      setLogs(data.logs);
      setTotalLogs(data.pagination.total);
    } catch {} finally { setLoading(false); }
  }, [token]);

  useEffect(() => { activeTab === 'users' ? fetchUsers() : fetchLogs(); }, [activeTab, fetchUsers, fetchLogs]);

  const changeRole = async (userId: string, role: string) => {
    try {
      const updated = await api.patch(`/admin/users/${userId}/role`, { role }, token);
      setUsers(u => u.map(x => x._id === userId ? updated : x));
      showToast(`✅ Role updated to ${role}`);
    } catch (err: any) { showToast(`⚠ ${err.message}`); }
  };

  const toggleUser = async (userId: string) => {
    try {
      const updated = await api.patch(`/admin/users/${userId}/toggle`, {}, token);
      setUsers(u => u.map(x => x._id === userId ? updated : x));
      showToast(`✅ User ${updated.isActive ? 'activated' : 'deactivated'}`);
    } catch (err: any) { showToast(`⚠ ${err.message}`); }
  };

  const deleteUser = async (userId: string, name: string) => {
    if (!confirm(`Delete user "${name}"? This cannot be undone.`)) return;
    try {
      await api.delete(`/admin/users/${userId}`, token);
      setUsers(u => u.filter(x => x._id !== userId));
      showToast('🗑 User deleted.');
    } catch (err: any) { showToast(`⚠ ${err.message}`); }
  };

  const inviteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const user = await api.post('/admin/users', inviteForm, token);
      setUsers(u => [user, ...u]);
      setShowInvite(false);
      setInviteForm({ name: '', email: '', password: '', role: 'employee', department: '' });
      showToast('✅ User created successfully!');
    } catch (err: any) { showToast(`⚠ ${err.message}`); }
  };

  const ACTION_ICONS: Record<string, string> = {
    'user.login': '🔑', 'user.logout': '👋', 'user.register': '🆕', 'user.created': '👤',
    'user.deactivated': '🚫', 'document.uploaded': '📄', 'document.deleted': '🗑',
    'chat.query': '✦', 'workflow.triggered': '▶', 'workflow.created': '◎',
    'admin.role_changed': '⚙', default: '◉',
  };

  return (
    <div className="app-layout">
      <Sidebar />
      <div className="main-content">
        <TopBar title="Admin Panel" subtitle="Manage users, roles, and audit logs" />
        <div className="page-container">
          <div className="flex justify-between items-center" style={{ marginBottom: '1.5rem' }}>
            <div className="tabs">
              <button className={`tab ${activeTab === 'users' ? 'active' : ''}`} onClick={() => setActiveTab('users')}>
                Users ({totalUsers})
              </button>
              <button className={`tab ${activeTab === 'audit' ? 'active' : ''}`} onClick={() => setActiveTab('audit')}>
                Audit Logs ({totalLogs})
              </button>
            </div>
            {activeTab === 'users' && (
              <button id="invite-user-btn" className="btn btn-primary btn-sm" onClick={() => setShowInvite(true)}>
                + Invite User
              </button>
            )}
          </div>

          {/* Users Tab */}
          {activeTab === 'users' && (
            <>
              <div className="flex gap-3" style={{ marginBottom: '1.25rem' }}>
                <div className="topbar-search" style={{ flex: 1 }}>
                  <span style={{ color: 'var(--text-muted)' }}>⌕</span>
                  <input
                    id="user-search"
                    placeholder="Search by name or email..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    style={{ background: 'transparent', border: 'none', outline: 'none', color: 'var(--text-primary)', fontSize: '0.875rem', width: '100%' }}
                  />
                </div>
                <select id="role-filter" className="select" style={{ width: 160 }} value={roleFilter} onChange={e => setRoleFilter(e.target.value)}>
                  <option value="">All Roles</option>
                  {ROLE_OPTIONS.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>

              <div className="glass-card">
                <div className="table-wrapper" style={{ border: 'none' }}>
                  <table>
                    <thead>
                      <tr>
                        <th>User</th><th>Role</th><th>Department</th><th>Status</th><th>Last Login</th><th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? [...Array(5)].map((_, i) => (
                        <tr key={i}>{[...Array(6)].map((_, j) => <td key={j}><div className="skeleton" style={{ height: 16, width: '80%' }} /></td>)}</tr>
                      )) : users.length === 0 ? (
                        <tr><td colSpan={6} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>No users found</td></tr>
                      ) : users.map(u => (
                        <tr key={u._id}>
                          <td>
                            <div className="flex items-center gap-2">
                              <div className="avatar" style={{ width: 28, height: 28, fontSize: '0.75rem' }}>
                                {u.name.slice(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <div className="text-sm" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{u.name}</div>
                                <div className="text-xs text-muted">{u.email}</div>
                              </div>
                            </div>
                          </td>
                          <td>
                            {u._id === me?._id ? (
                              <span className={`badge ${ROLE_BADGE[u.role] || 'badge-muted'}`}>{u.role}</span>
                            ) : (
                              <select
                                id={`role-select-${u._id}`}
                                className="select"
                                style={{ width: 120, padding: '0.25rem 0.5rem' }}
                                value={u.role}
                                onChange={e => changeRole(u._id, e.target.value)}
                              >
                                {ROLE_OPTIONS.map(r => <option key={r} value={r}>{r}</option>)}
                              </select>
                            )}
                          </td>
                          <td className="text-sm">{u.department || '—'}</td>
                          <td>
                            <span className={`badge ${u.isActive ? 'badge-success' : 'badge-muted'}`}>
                              {u.isActive ? 'Active' : 'Deactivated'}
                            </span>
                          </td>
                          <td className="text-xs">{fmtDate(u.lastLogin)}</td>
                          <td>
                            <div className="flex gap-2">
                              {u._id !== me?._id && (
                                <>
                                  <button
                                    id={`toggle-user-${u._id}`}
                                    className="btn btn-ghost btn-sm"
                                    onClick={() => toggleUser(u._id)}
                                  >
                                    {u.isActive ? 'Deactivate' : 'Activate'}
                                  </button>
                                  <button
                                    id={`delete-user-${u._id}`}
                                    className="btn btn-danger btn-sm"
                                    onClick={() => deleteUser(u._id, u.name)}
                                  >
                                    🗑
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* Audit Logs Tab */}
          {activeTab === 'audit' && (
            <div className="glass-card">
              <div className="table-wrapper" style={{ border: 'none' }}>
                <table>
                  <thead>
                    <tr><th>Action</th><th>User</th><th>Resource</th><th>Status</th><th>IP</th><th>Time</th></tr>
                  </thead>
                  <tbody>
                    {loading ? [...Array(8)].map((_, i) => (
                      <tr key={i}>{[...Array(6)].map((_, j) => <td key={j}><div className="skeleton" style={{ height: 16, width: '80%' }} /></td>)}</tr>
                    )) : logs.length === 0 ? (
                      <tr><td colSpan={6} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>No logs found</td></tr>
                    ) : logs.map(log => (
                      <tr key={log._id}>
                        <td>
                          <div className="flex items-center gap-2">
                            <span>{ACTION_ICONS[log.action] || ACTION_ICONS.default}</span>
                            <code style={{ fontSize: '0.8125rem' }}>{log.action}</code>
                          </div>
                        </td>
                        <td className="text-xs">{log.user?.name || log.userEmail || '—'}</td>
                        <td className="text-xs text-muted">{log.resourceType ? `${log.resourceType}` : '—'}</td>
                        <td>
                          <span className={`badge ${log.status === 'success' ? 'badge-success' : 'badge-danger'}`}>{log.status}</span>
                        </td>
                        <td className="text-xs font-mono">{log.ipAddress || '—'}</td>
                        <td className="text-xs">{fmtDate(log.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Invite User Modal */}
      {showInvite && (
        <div className="modal-overlay" onClick={() => setShowInvite(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Invite New User</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowInvite(false)}>✕</button>
            </div>
            <form onSubmit={inviteUser} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="form-group">
                <label className="form-label">Full Name</label>
                <input id="invite-name" className="input" required value={inviteForm.name}
                  onChange={e => setInviteForm(f => ({ ...f, name: e.target.value }))} placeholder="Jane Doe" />
              </div>
              <div className="form-group">
                <label className="form-label">Email</label>
                <input id="invite-email" className="input" type="email" required value={inviteForm.email}
                  onChange={e => setInviteForm(f => ({ ...f, email: e.target.value }))} placeholder="jane@company.com" />
              </div>
              <div className="form-group">
                <label className="form-label">Temporary Password</label>
                <input id="invite-password" className="input" type="password" required minLength={8} value={inviteForm.password}
                  onChange={e => setInviteForm(f => ({ ...f, password: e.target.value }))} placeholder="Min. 8 characters" />
              </div>
              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Role</label>
                  <select id="invite-role" className="select" value={inviteForm.role}
                    onChange={e => setInviteForm(f => ({ ...f, role: e.target.value }))}>
                    {ROLE_OPTIONS.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Department</label>
                  <input id="invite-dept" className="input" value={inviteForm.department}
                    onChange={e => setInviteForm(f => ({ ...f, department: e.target.value }))} placeholder="Engineering..." />
                </div>
              </div>
              <div className="flex gap-3" style={{ marginTop: '0.5rem' }}>
                <button id="invite-submit" type="submit" className="btn btn-primary">Create User</button>
                <button type="button" className="btn btn-secondary" onClick={() => setShowInvite(false)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast-container">
          <div className={`toast ${toast.startsWith('✅') ? 'success' : toast.startsWith('⚠') ? 'error' : 'info'}`}>{toast}</div>
        </div>
      )}
    </div>
  );
}
