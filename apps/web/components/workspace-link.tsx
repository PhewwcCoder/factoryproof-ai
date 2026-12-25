'use client';
import Link from 'next/link';
import type { ComponentProps } from 'react';

/**
 * Moves between workspace screens without asking the server again. Every screen renders from the
 * workspace the browser already holds, so only the address changes. Modified clicks stay native.
 */
export function WorkspaceLink({ href, onClick, ...rest }: Omit<ComponentProps<typeof Link>, 'href'> & { href: string }) {
  return (
    <Link
      {...rest}
      href={href}
      prefetch={false}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (location.pathname !== href) history.pushState(null, '', href);
        scrollTo(0, 0);
      }}
    />
  );
}
