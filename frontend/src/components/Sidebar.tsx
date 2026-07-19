import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { section: 'Main', items: [
    { to: '/dashboard',  icon: '⬡', label: 'Dashboard' },
    { to: '/assistant',  icon: '✦', label: 'AI Assistant' },
  ]},
  { section: 'Knowledge', items: [
    { to: '/knowledge',  icon: '◈', label: 'Knowledge Base' },
  ]},
  { section: 'Automation', items: [
    { to: '/workflows',  icon: '◎', label: 'Workflow Builder' },
    { to: '/monitor',    icon: '◉', label: 'Monitor' },
  ]},
  { section: 'Insights', items: [
    { to: '/analytics',  icon: '◆', label: 'Analytics' },
  ]},
];

const ADMIN_ITEMS = [
  { to: '/admin', icon: '⊕', label: 'Admin Panel' },
];

export function Sidebar() {
  const { user, logout, isAdmin } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => { logout(); navigate('/login'); };

  const initials = user?.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'U';

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <div className="sidebar-logo-icon">⬡</div>
        <div>
          <span className="sidebar-logo-text">API Cortex</span>
          <span className="sidebar-logo-sub">Knowledge Dashboard</span>
        </div>
      </div>

      <nav className="sidebar-nav">
        {NAV_ITEMS.map(({ section, items }) => (
          <div key={section}>
            <p className="nav-section-title">{section}</p>
            {items.map(({ to, icon, label }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              >
                <span className="nav-item-icon">{icon}</span>
                {label}
              </NavLink>
            ))}
          </div>
        ))}

        {isAdmin && (
          <div>
            <p className="nav-section-title">System</p>
            {ADMIN_ITEMS.map(({ to, icon, label }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              >
                <span className="nav-item-icon">{icon}</span>
                {label}
              </NavLink>
            ))}
          </div>
        )}
      </nav>

      <div className="sidebar-footer">
        <div className="user-chip" onClick={handleLogout} title="Click to logout">
          <div className="avatar">
            {initials}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.875rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.name}</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.role}</div>
          </div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>↗</span>
        </div>
      </div>
    </aside>
  );
}
