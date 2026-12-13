'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BookOpen,
  Building2,
  ClipboardCheck,
  FileStack,
  GitCompareArrows,
  LayoutDashboard,
  LogOut,
  Menu,
  ReceiptText,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { Brand } from './ui';
import { useWorkspace } from './workspace-context';
import { api } from '@/lib/api';
const routes = [
  { href: '/workspace', name: 'Overview', icon: LayoutDashboard },
  { href: '/workspace/evidence', name: 'Evidence vault', icon: FileStack },
  { href: '/workspace/buyers', name: 'Buyer requirements', icon: Users },
  { href: '/workspace/compare', name: 'Cross-buyer comparison', icon: GitCompareArrows },
  { href: '/workspace/reviews', name: 'Human review', icon: ClipboardCheck },
  { href: '/workspace/reports', name: 'Reports', icon: ReceiptText },
];
export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const path = usePathname(),
    { data, busy, mutate, blocked } = useWorkspace(),
    router = useRouter();
  const [menu, setMenu] = useState(false),
    [error, setError] = useState(''),
    [resetting, setResetting] = useState(false);
  const pending = data.run?.findings.filter((f) => !f.review).length || 0;
  return (
    <div className="app-shell">
      <aside className={`sidebar ${menu ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <Brand />
          <button
            className="icon-button mobile-menu"
            aria-label="Toggle navigation"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            <Menu size={22} />
          </button>
        </div>
        <div className="sidebar-content">
          <div className="factory-switch">
            <Building2 size={20} />
            <div>
              <strong>{data.name}</strong>
              <span>{data.demo ? 'Demonstration workspace' : 'Factory workspace'}</span>
            </div>
          </div>
          <span className="nav-label">Workspace</span>
          <nav aria-label="Workspace">
            {routes.map(({ href, name, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setMenu(false)}
                className={path === href ? 'active' : ''}
                aria-current={path === href ? 'page' : undefined}
              >
                <Icon size={19} />
                <span>{name}</span>
                {href.endsWith('reviews') && pending > 0 && <small>{pending}</small>}
              </Link>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="demo-note">
              <span className="small-square" />
              <strong>{data.demo ? 'Synthetic demonstration' : 'Private workspace'}</strong>
              <p>
                {data.demo
                  ? 'Fictional buyers. Traceable records. Your changes stay in this session’s workspace.'
                  : 'Source documents stay private to your factory.'}
              </p>
            </div>
            <Link className="help-link" href="/docs">
              <BookOpen size={18} />
              Documentation
            </Link>
            <div className="user-row">
              <span className="avatar">CR</span>
              <div>
                <strong>{data.demo ? 'Demo reviewer' : data.role.replace('_', ' ')}</strong>
                <span>FactoryProof workspace</span>
              </div>
              <button
                aria-label="Sign out"
                className="icon-button"
                onClick={async () => {
                  try {
                    await api('/auth/logout', { method: 'POST' });
                    router.push('/');
                    router.refresh();
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                <LogOut size={17} />
              </button>
            </div>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </div>
        </div>
      </aside>
      <div className="app-main">
        <header className="workspace-top">
          <span>
            <Building2 size={15} />
            {data.name}
          </span>
          <div>
            <span className="demo-tag">
              {data.demo
                ? 'Synthetic Demonstration \u2014 Not an Official Compliance Assessment'
                : 'Private environment'}
            </span>
            {data.demo && (
              <button
                className="text-button"
                disabled={!!busy || resetting}
                onClick={async () => {
                  setResetting(true);
                  setError('');
                  try {
                    await mutate('reset', () => api('/auth/reset-demo', { method: 'POST' }));
                    location.replace('/workspace/evidence');
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setResetting(false);
                  }
                }}
              >
                {resetting ? 'Resetting...' : 'Reset demo'}
              </button>
            )}
            <span className="avatar small">CR</span>
          </div>
        </header>
        {blocked ? (
          <div role="alert" className="notice">
            Refresh failed. Reload before making another change.
            <button className="button secondary" onClick={() => location.reload()}>
              Reload workspace
            </button>
          </div>
        ) : (
          children
        )}
        <footer className="workspace-footer">
          <span>Source-grounded evidence preparation</span>
          <span>Human review required. Not compliance certification.</span>
        </footer>
      </div>
    </div>
  );
}
