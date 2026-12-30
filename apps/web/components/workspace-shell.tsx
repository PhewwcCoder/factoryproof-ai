'use client';
import Link from 'next/link';
import { WorkspaceLink } from './workspace-link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  Building2,
  ClipboardCheck,
  GitCompareArrows,
  LogOut,
  Menu,
  MessageCircleQuestion,
  ReceiptText,
  Users,
} from 'lucide-react';
import { useState, useRef } from 'react';
import { Brand } from './ui';
import { useWorkspace } from './workspace-context';
import { api } from '@/lib/api';
import { LangToggle, useNum, useT } from '@/lib/i18n';
// The assistant is one destination with three tools; its tabs are links to the other two.
const assistant = ['/workspace/ask', '/workspace/request', '/workspace/conflicts'];
const routes = [
  { href: '/workspace', name: 'nav.overview', icon: Building2 },
  { href: '/workspace/buyers', name: 'nav.buyers', icon: Users },
  { href: '/workspace/compare', name: 'nav.compare', icon: GitCompareArrows },
  { href: '/workspace/reviews', name: 'nav.reviews', icon: ClipboardCheck },
  { href: '/workspace/reports', name: 'nav.reports', icon: ReceiptText },
  { href: '/workspace/ask', name: 'nav.ask', icon: MessageCircleQuestion },
] as const;
export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const path = usePathname(),
    { data, busy, mutate, blocked, expired, updatesDelayed, retryUpdates } = useWorkspace(),
    t = useT(),
    n = useNum();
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
            {!data.demo && (
              <>
                <span className="site">
                  <Building2 size={16} />
                  {data.name}
                </span>
                <span className="demo-tag">Private workspace</span>
              </>
            )}
            <div className="workspace-language">
              <span>{t('lang.caption')}</span>
              <LangToggle />
            </div>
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
                <WorkspaceLink
                  key={href}
                  href={href}
                  className={name === 'nav.ask' ? 'assistant-link' : undefined}
                  onClick={() => setMenu(false)}
                  aria-current={
                    path === href ||
                    (href === '/workspace' &&
                      ['/workspace/evidence', '/workspace/overview'].includes(path)) ||
                    (assistant.includes(href) && assistant.includes(path))
                      ? 'page'
                      : undefined
                  }
                >
                  <Icon size={17} />
                  {t(name)}
                  {name === 'nav.reviews' && pending > 0 && (
                    <small className="review-count">{n(pending)}</small>
                  )}
                </WorkspaceLink>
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
      {updatesDelayed && !blocked && !expired && (
        <div className="wrap alert" role="status">
          <span>{t('workspace.offline')}</span>
          <button className="button secondary" onClick={retryUpdates}>
            {t('source.retry')}
          </button>
        </div>
      )}
      {expired ? (
        <div className="wrap notice" role="alert">
          {t('workspace.expired')}
          <a className="button secondary" href="/login">
            {t('workspace.signIn')}
          </a>
        </div>
      ) : blocked ? (
        <div role="alert" className="wrap notice">
          Refresh failed. Reload before making another change.
          <button className="button secondary" onClick={() => location.reload()}>
            Reload workspace
          </button>
        </div>
      ) : (
        children
      )}
    </div>
  );
}
