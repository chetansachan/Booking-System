import { NavLink, Outlet, Link } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  LayoutDashboard,
  LogOut,
  BriefcaseBusiness,
} from 'lucide-react';
import { Logo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/features/auth/store';
import { useLogout } from '@/features/auth/hooks';
import { cn, initials } from '@/lib/utils';

const nav = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/resources', label: 'Resources', icon: BriefcaseBusiness },
  { to: '/admin/bookings', label: 'Bookings', icon: CalendarDays },
];

export function AdminLayout() {
  const user = useAuthStore((state) => state.user);
  const logout = useLogout();

  return (
    <div className="min-h-screen bg-bg lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="hidden border-r border-line bg-surface/70 p-5 lg:flex lg:flex-col">
        <Logo />
        <p className="eyebrow mt-8">Operations</p>
        <nav className="mt-3 flex flex-1 flex-col gap-1" aria-label="Admin">
          {nav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted transition hover:bg-surface-2 hover:text-ink',
                    isActive && 'bg-accent-soft text-accent',
                  )
                }
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>
        <Link
          to="/"
          className="mb-4 inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-muted hover:bg-surface-2 hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" /> Back to site
        </Link>
        <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-ink">
            {initials(user?.displayName ?? 'Admin')}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{user?.displayName}</p>
            <p className="truncate text-xs text-muted">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={() => logout.mutate()}
            className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-ink"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-line bg-bg/85 px-5 backdrop-blur-xl lg:px-8">
          <div className="lg:hidden">
            <Logo />
          </div>
          <div className="hidden text-sm text-muted lg:block">
            Admin console
          </div>
          <div className="flex items-center gap-2">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'rounded-full px-3 py-1.5 text-xs font-medium text-muted lg:hidden',
                    isActive && 'bg-surface-2 text-ink',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
            <Button variant="outline" size="sm" onClick={() => logout.mutate()} className="lg:hidden">
              Sign out
            </Button>
          </div>
        </header>
        <main className="p-5 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
