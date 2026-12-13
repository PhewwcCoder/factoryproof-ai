'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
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
import { useState, useRef } from 'react';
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
    { data, busy, mutate, blocked } = useWorkspace();
  const [menu, setMenu] = useState(false),
    [error, setError] = useState(''),
    [resetting, setResetting] = useState(false);
  const pending = data.run?.findings.filter((f) => !f.review).length || 0;

  const toggle = useRef<HTMLButtonElement>(null);
  return (
    <div className="app-shell">
      <header
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setMenu(false);
            toggle.current?.focus();
          }
        }}
      >
        <div className="mast">
          <div className="wrap">
            <Brand />
            <span className="site">
              <Building2 size={16} />
              {data.name}
            </span>
            <span className="demo-tag">
              {data.demo
                ? 'Synthetic Demonstration — Not an Official Compliance Assessment'
                : 'Private workspace'}
            </span>
            <button
              ref={toggle}
              className="icon-button mobile-menu"
              aria-label="Toggle navigation"
              aria-controls="routes"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              <Menu />
            </button>
          </div>
        </div>
        <div id="routes" className={menu ? 'routes open' : 'routes'}>
          <div className="wrap">
            <nav aria-label="Workspace">
              {routes.map(({ href, name, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMenu(false)}
                  aria-current={path === href ? 'page' : undefined}
                >
                  <Icon size={17} />
                  {name}
                  {href.endsWith('reviews') && pending > 0 && <small>{pending}</small>}
                </Link>
              ))}
            </nav>
            <div className="utilities">
              {data.demo && (
                <button
                  disabled={!!busy || resetting}
                  onClick={async () => {
                    setResetting(true);
                    try {
                      await mutate('reset', () => api('/auth/reset-demo', { method: 'POST' }));
                      location.replace('/workspace/evidence');
                    } catch (e) {
                      setError((e as Error).message);
                      setResetting(false);
                    }
                  }}
                >
                  {resetting ? 'Resetting…' : 'Reset demo'}
                </button>
              )}
              <Link aria-label="Documentation" title="Documentation" href="/docs">
                <BookOpen size={18} />
              </Link>
              <button
                aria-label="Sign out"
                title="Sign out"
                disabled={!!busy}
                onClick={async () => {
                  try {
                    await api('/auth/logout', { method: 'POST' });
                    location.replace('/');
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                <LogOut size={18} />
              </button>
            </div>
          </div>
        </div>
      </header>
      {error && (
        <p className="wrap error" role="alert">
          {error}
        </p>
      )}
      {blocked ? (
        <div role="alert" className="wrap notice">
          Refresh failed. Reload before making another change.
          <button className="button secondary" onClick={() => location.reload()}>
            Reload workspace
          </button>
        </div>
      ) : (
        children
      )}
      <footer className="wrap workspace-footer">
        <span>
          {data.user} · {data.role.replaceAll('_', ' ')}
        </span>
        <span>Evidence preparation only · Human review required</span>
      </footer>
    </div>
  );
}
