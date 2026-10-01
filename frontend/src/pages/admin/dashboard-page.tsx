import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarCheck2, CalendarX2, BriefcaseBusiness, Users } from 'lucide-react';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAdminBookings, useAdminResources } from '@/features/admin/hooks';
import { formatBookingRange, isFuture } from '@/lib/time';
import { useAuthStore } from '@/features/auth/store';

export default function AdminDashboardPage() {
  const user = useAuthStore((state) => state.user);
  const bookings = useAdminBookings();
  const resources = useAdminResources();

  const stats = useMemo(() => {
    const all = bookings.data ?? [];
    const confirmed = all.filter((booking) => booking.status === 'CONFIRMED');
    const upcoming = confirmed.filter((booking) => isFuture(booking.startAt));
    const cancelled = all.filter((booking) => booking.status === 'CANCELLED');
    const activeResources = (resources.data ?? []).filter((resource) => resource.active);
    return { all, confirmed, upcoming, cancelled, activeResources };
  }, [bookings.data, resources.data]);

  const timezoneFor = (resourceId: string) =>
    resources.data?.find((resource) => resource.id === resourceId)?.timezone ?? 'UTC';

  const total = Math.max(stats.all.length, 1);
  const distribution = [
    { label: 'Confirmed', value: stats.confirmed.length, className: 'bg-success' },
    { label: 'Upcoming', value: stats.upcoming.length, className: 'bg-accent' },
    { label: 'Cancelled', value: stats.cancelled.length, className: 'bg-muted' },
  ];

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Overview</p>
          <h1 className="mt-2 text-4xl">Welcome back, {user?.displayName?.split(' ')[0]}.</h1>
          <p className="mt-2 text-sm text-muted">Live operational snapshot from the booking service.</p>
        </div>
        <Link to="/admin/bookings" className="inline-flex items-center gap-2 text-sm font-medium text-accent">
          All bookings <ArrowUpRight className="h-4 w-4" />
        </Link>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Total bookings', value: stats.all.length, icon: CalendarCheck2, tone: 'text-accent' },
          { label: 'Upcoming', value: stats.upcoming.length, icon: Users, tone: 'text-success' },
          { label: 'Cancelled', value: stats.cancelled.length, icon: CalendarX2, tone: 'text-danger' },
          { label: 'Active resources', value: stats.activeResources.length, icon: BriefcaseBusiness, tone: 'text-ink' },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-sm text-muted">{stat.label}</p>
                <Icon className={`h-4 w-4 ${stat.tone}`} />
              </div>
              {bookings.isPending || resources.isPending ? (
                <Skeleton className="mt-3 h-9 w-16" />
              ) : (
                <p className="mt-2 font-display text-4xl font-semibold">{stat.value}</p>
              )}
            </Card>
          );
        })}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.4fr_0.6fr]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="font-semibold">Recent bookings</h2>
            <Link to="/admin/bookings" className="text-xs font-medium text-accent">View all</Link>
          </div>
          {bookings.isPending ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-14" />)}
            </div>
          ) : stats.all.length === 0 ? (
            <p className="p-6 text-sm text-muted">No bookings yet. Create a resource and book it from the public site.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-surface-2/60 text-xs uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-5 py-3 font-medium">Guest</th>
                    <th className="px-5 py-3 font-medium">Resource</th>
                    <th className="px-5 py-3 font-medium">When</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {stats.all.slice(0, 5).map((booking) => (
                    <tr key={booking.id}>
                      <td className="px-5 py-3">
                        <p className="font-medium">{booking.userEmail ?? booking.userId}</p>
                        <p className="text-xs text-muted">#{booking.id.slice(0, 8)}</p>
                      </td>
                      <td className="px-5 py-3">{booking.resourceName}</td>
                      <td className="px-5 py-3 text-muted">{formatBookingRange(booking.startAt, booking.endAt, timezoneFor(booking.resourceId))}</td>
                      <td className="px-5 py-3"><StatusBadge status={booking.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold">Status mix</h2>
          <div className="mt-5 space-y-4">
            {distribution.map((item) => (
              <div key={item.label}>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted">{item.label}</span>
                  <span className="font-medium">{item.value}</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2">
                  <div
                    className={`h-full rounded-full ${item.className}`}
                    style={{ width: `${Math.round((item.value / total) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-6 rounded-xl bg-accent-soft p-3 text-xs text-accent">
            <p className="font-semibold">Backend guarantee</p>
            <p className="mt-1 leading-relaxed">Confirmed ranges are protected by a Postgres exclusion constraint, not an application check.</p>
          </div>
        </Card>
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h2 className="font-semibold">Resources</h2>
          <p className="text-sm text-muted">Add availability or pause a resource.</p>
        </div>
        <Link to="/admin/resources">
          <Badge tone="accent">Manage resources</Badge>
        </Link>
      </Card>
    </div>
  );
}
