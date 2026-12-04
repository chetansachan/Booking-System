import { Link, Outlet } from 'react-router-dom';
import { ArrowLeft, CalendarCheck, ShieldCheck, Sparkles } from 'lucide-react';
import { Logo } from '@/components/brand/logo';

export function AuthLayout() {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-ink p-10 text-bg lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -left-20 top-1/4 h-80 w-80 rounded-full bg-accent/40 blur-3xl" />
        <div className="absolute -right-24 bottom-10 h-96 w-96 rounded-full bg-[#f59e0b]/20 blur-3xl" />
        <div className="relative">
          <Link to="/" className="inline-flex items-center gap-2.5 font-display text-xl font-semibold">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-accent-ink">
              <CalendarCheck className="h-5 w-5" />
            </span>
            Booking Platform
          </Link>
        </div>
        <div className="relative max-w-md space-y-6">
          <p className="text-4xl font-display leading-tight">
            The calm way to book the people and rooms you need.
          </p>
          <ul className="space-y-3 text-sm text-bg/75">
            <li className="flex items-center gap-2"><Sparkles className="h-4 w-4" /> Real-time availability, no double-booking</li>
            <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Secure sessions with refresh rotation</li>
            <li className="flex items-center gap-2"><CalendarCheck className="h-4 w-4" /> Manage and reschedule in seconds</li>
          </ul>
        </div>
        <p className="relative text-xs text-bg/50">A portfolio project with a tested backend.</p>
      </div>

      <div className="flex min-h-screen flex-col bg-bg">
        <div className="flex items-center justify-between p-6 lg:hidden">
          <Logo />
        </div>
        <div className="flex flex-1 items-center justify-center px-6 py-10">
          <div className="w-full max-w-md">
            <Link to="/" className="mb-8 inline-flex items-center gap-2 text-sm text-muted hover:text-ink">
              <ArrowLeft className="h-4 w-4" /> Back to booking
            </Link>
            <Outlet />
          </div>
        </div>
      </div>
    </div>
  );
}
