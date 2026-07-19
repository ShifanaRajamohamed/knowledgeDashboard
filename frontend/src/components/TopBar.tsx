import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

interface TopBarProps {
  title: string;
  subtitle?: string;
}

export function TopBar({ title, subtitle }: TopBarProps) {
  const [search, setSearch] = useState('');
  const navigate = useNavigate();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (search.trim()) navigate(`/knowledge?q=${encodeURIComponent(search.trim())}`);
  };

  return (
    <header className="topbar">
      <div>
        <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>{title}</h2>
        {subtitle && <p style={{ fontSize: '0.75rem', margin: 0 }}>{subtitle}</p>}
      </div>

      <form className="topbar-search" onSubmit={handleSearch}>
        <span style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>⌕</span>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search documents..."
          aria-label="Search documents"
        />
      </form>

      <div className="flex gap-3 items-center">
        <button
          className="btn btn-ghost btn-icon"
          title="Go to AI Assistant"
          onClick={() => navigate('/assistant')}
          aria-label="Open AI Assistant"
          style={{ fontSize: '1rem' }}
        >
          ✦
        </button>
        <div
          style={{
            width: 8, height: 8,
            borderRadius: '50%',
            background: 'var(--success)',
            boxShadow: '0 0 8px var(--success)',
          }}
          title="System online"
        />
      </div>
    </header>
  );
}
