import { Link, NavLink } from 'react-router-dom';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { useState } from 'react';
import { Logo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/features/auth/store';
import { useLogout } from '@/features/auth/hooks';
import { useUiStore } from '@/features/preferences/store';
import { initials, cn } from '@/lib/utils';

const links = [
  { to: '/resources', label: 'Browse' },
  { to: '/#how-it-works', label: 'How it works' },
];

export function Navbar() {
  const [open, setOpen] = useState(false);
  const user = useAuthStore((state) => state.user);
  const status = useAuthStore((state) => state.status);
  const theme = useUiStore((state) => state.theme);
  const toggleTheme = useUiStore((state) => state.toggleTheme);
  const logout = useLogout();

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/85 backdrop-blur-xl">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Logo />

        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                cn(
                  'rounded-full px-3.5 py-2 text-sm font-medium text-muted transition hover:bg-surface-2 hover:text-ink',
                  isActive && 'text-ink',
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
          {status === 'authed' ? (
            <NavLink
              to="/me/bookings"
              className={({ isActive }) =>
                cn(
                  'rounded-full px-3.5 py-2 text-sm font-medium text-muted transition hover:bg-surface-2 hover:text-ink',
                  isActive && 'text-ink',
                )
              }
            >
              My bookings
            </NavLink>
          ) : null}
          {user?.role === 'ADMIN' ? (
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                cn(
                  'rounded-full px-3.5 py-2 text-sm font-medium text-muted transition hover:bg-surface-2 hover:text-ink',
                  isActive && 'text-ink',
                )
              }
            >
              Admin
            </NavLink>
          ) : null}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="grid h-10 w-10 place-items-center rounded-full border border-line text-muted transition hover:bg-surface-2 hover:text-ink"
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {status === 'authed' && user ? (
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                to="/me/bookings"
                className="flex items-center gap-2 rounded-full border border-line py-1 pl-1 pr-3 transition hover:bg-surface-2"
              >
                <span className="grid h-8 w-8 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
                  {initials(user.displayName)}
                </span>
                <span className="max-w-32 truncate text-sm font-medium">{user.displayName}</span>
              </Link>
              <Button variant="ghost" size="sm" onClick={() => logout.mutate()} loading={logout.isPending}>
                Sign out
              </Button>
            </div>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link to="/login" className="text-sm font-medium text-muted hover:text-ink">
                Sign in
              </Link>
              <Link
                to="/register"
                className="inline-flex h-9 items-center rounded-full bg-accent px-4 text-sm font-medium text-accent-ink"
              >
                Get started
              </Link>
            </div>
          )}

          <button
            type="button"
            className="grid h-10 w-10 place-items-center rounded-full border border-line text-muted md:hidden"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open ? (
        <div id="mobile-menu" className="border-t border-line bg-bg px-5 py-4 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile">
            {links.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-surface-2"
              >
                {link.label}
              </Link>
            ))}
            {status === 'authed' ? (
              <Link
                to="/me/bookings"
                onClick={() => setOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-surface-2"
              >
                My bookings
              </Link>
            ) : null}
            {user?.role === 'ADMIN' ? (
              <Link
                to="/admin"
                onClick={() => setOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-surface-2"
              >
                Admin
              </Link>
            ) : null}
            <div className="mt-2 flex gap-2 border-t border-line pt-3">
              {status === 'authed' ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setOpen(false);
                    logout.mutate();
                  }}
                >
                  Sign out
                </Button>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setOpen(false)}
                    className="inline-flex h-9 items-center rounded-full border border-line px-4 text-sm font-medium"
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setOpen(false)}
                    className="inline-flex h-9 items-center rounded-full bg-accent px-4 text-sm font-medium text-accent-ink"
                  >
                    Get started
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
