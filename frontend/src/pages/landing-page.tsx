import { useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarCheck2,
  Check,
  Clock3,
  Mail,
  MousePointerClick,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ResourceCard } from '@/features/resources/components/resource-card';
import { useResources } from '@/features/resources/hooks';
import { gsap, useGSAP } from '@/lib/motion/gsap';
import { useReveal, useStaggerIn } from '@/lib/motion/hooks';
import { dur, ease } from '@/lib/motion/tokens';

const steps = [
  { icon: Search, title: 'Browse', copy: 'Find a clinician, room or studio by name, type and timezone.' },
  { icon: CalendarCheck2, title: 'Pick a slot', copy: 'Availability is calculated in the resource timezone, DST included.' },
  { icon: ShieldCheck, title: 'Confirm', copy: 'A database exclusion constraint makes double-booking impossible.' },
  { icon: Mail, title: 'Get email', copy: 'A transactional outbox delivers the confirmation, reliably.' },
];

export default function LandingPage() {
  const hero = useRef<HTMLDivElement>(null);
  const featured = useResources();
  const featuredRef = useStaggerIn<HTMLDivElement>('.resource-card', [
    featured.data?.length ?? 0,
  ]);
  const howRef = useReveal<HTMLDivElement>();
  const trustRef = useReveal<HTMLDivElement>();

  useGSAP(
    () => {
      if (!hero.current) return;
      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        const timeline = gsap.timeline({ defaults: { ease: ease.out } });
        timeline
          .fromTo(
            '[data-hero="eyebrow"]',
            { autoAlpha: 0, y: 12 },
            { autoAlpha: 1, y: 0, duration: dur.md },
          )
          .fromTo(
            '[data-hero="line"]',
            { autoAlpha: 0, yPercent: 100 },
            { autoAlpha: 1, yPercent: 0, duration: dur.lg, stagger: 0.09 },
            '-=0.2',
          )
          .fromTo(
            '[data-hero="copy"]',
            { autoAlpha: 0, y: 14 },
            { autoAlpha: 1, y: 0, duration: dur.md },
            '-=0.45',
          )
          .fromTo(
            '[data-hero="actions"]',
            { autoAlpha: 0, y: 10 },
            { autoAlpha: 1, y: 0, duration: dur.md },
            '-=0.3',
          )
          .fromTo(
            '[data-hero="card"]',
            { autoAlpha: 0, y: 28, rotate: -1.5 },
            { autoAlpha: 1, y: 0, rotate: 0, duration: dur.lg },
            '-=0.7',
          );
      });
      return () => media.revert();
    },
    { scope: hero },
  );

  return (
    <div>
      <section ref={hero} className="relative overflow-hidden border-b border-line">
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-40" />
        <div className="pointer-events-none absolute -left-24 top-16 h-72 w-72 rounded-full bg-accent/20 blur-3xl" />
        <div className="pointer-events-none absolute -right-20 top-40 h-80 w-80 rounded-full bg-[#f59e0b]/15 blur-3xl" />

        <div className="container-page relative grid gap-14 py-16 sm:py-24 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-28">
          <div>
            <p data-hero="eyebrow" className="eyebrow inline-flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              Appointment infrastructure, done properly
            </p>
            {/* The reveal masks extend 0.2em below each line so descenders are not clipped. */}
            <h1 className="mt-5 text-balance text-5xl leading-[1.02] sm:text-6xl lg:text-7xl">
              <span className="block [clip-path:inset(0_0_-0.2em_0)]">
                <span data-hero="line" className="block">Book the right</span>
              </span>
              <span className="block [clip-path:inset(0_0_-0.2em_0)]">
                <span data-hero="line" className="block">person.</span>
              </span>
              <span className="block [clip-path:inset(0_0_-0.2em_0)]">
                <span data-hero="line" className="block italic text-accent">Keep the right time.</span>
              </span>
            </h1>
            <p data-hero="copy" className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
              A calm booking experience for clinics, studios and shared spaces — with real
              availability, timezone-aware slots and a backend that refuses to double-book.
            </p>
            <div data-hero="actions" className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/resources">
                <Button size="lg">
                  Find a time <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <a href="#how-it-works">
                <Button variant="outline" size="lg">How it works</Button>
              </a>
            </div>
            <div data-hero="copy" className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-success" /> No double-booking</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-success" /> Email confirmation</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-success" /> DST-safe times</span>
            </div>
          </div>

          <div data-hero="card" className="relative mx-auto w-full max-w-md">
            <div className="absolute -inset-3 -z-10 rounded-[2rem] bg-accent/10 blur-2xl" />
            <div className="card-surface animate-float overflow-hidden rounded-3xl shadow-lift">
              <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <div>
                  <p className="text-sm font-semibold">Dr. Meera Nair</p>
                  <p className="text-xs text-muted">Cardiology · Asia/Kolkata</p>
                </div>
                <Badge tone="success">Today</Badge>
              </div>
              <div className="space-y-4 p-5">
                <div className="flex gap-2">
                  {['Mon 02', 'Tue 03', 'Wed 04', 'Thu 05'].map((day, index) => (
                    <div
                      key={day}
                      className={`flex-1 rounded-xl border px-2 py-2 text-center text-[11px] ${
                        index === 0
                          ? 'border-accent bg-accent text-accent-ink'
                          : 'border-line text-muted'
                      }`}
                    >
                      {day}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {['09:00', '09:30', '10:00', '10:30', '11:00', '11:30'].map((time, index) => (
                    <div
                      key={time}
                      className={`rounded-lg border px-2 py-2 text-center text-xs ${
                        index === 2
                          ? 'border-accent bg-accent-soft font-semibold text-accent'
                          : index === 4
                            ? 'border-line/60 text-muted/50 line-through'
                            : 'border-line text-ink'
                      }`}
                    >
                      {time}
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-3">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-success/15 text-success">
                    <Check className="h-4 w-4" />
                  </span>
                  <div className="text-xs">
                    <p className="font-semibold text-ink">10:00 – 10:30 secured</p>
                    <p className="text-muted">Confirmation queued via outbox</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute -bottom-5 -left-4 hidden items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-3 shadow-soft sm:flex">
              <ShieldCheck className="h-5 w-5 text-success" />
              <div>
                <p className="text-xs font-semibold">Concurrency-safe</p>
                <p className="text-[11px] text-muted">20 parallel bookings → 1 winner</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="how-it-works" ref={howRef} className="container-page py-20 sm:py-24">
        <div className="max-w-2xl">
          <p className="eyebrow">The flow</p>
          <h2 className="mt-3 text-4xl sm:text-5xl">Four steps. No surprises.</h2>
          <p className="mt-4 text-muted">
            The interface stays calm because the hard parts — conflicts, events and retries — live
            behind a typed API.
          </p>
        </div>
        <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, index) => {
            const Icon = step.icon;
            return (
              <li key={step.title} className="card-surface relative p-5">
                <span className="absolute right-4 top-4 text-xs font-semibold text-muted/60">
                  0{index + 1}
                </span>
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-lg font-semibold">{step.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{step.copy}</p>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="border-y border-line bg-surface/50 py-20">
        <div className="container-page">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Featured availability</p>
              <h2 className="mt-3 text-4xl">Start with someone good.</h2>
            </div>
            <Link to="/resources" className="inline-flex items-center gap-2 text-sm font-medium text-accent">
              Browse everything <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div ref={featuredRef} className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.isPending
              ? Array.from({ length: 3 }, (_, index) => (
                  <div key={index} className="card-surface overflow-hidden">
                    <Skeleton className="h-40 rounded-none" />
                    <div className="space-y-3 p-5">
                      <Skeleton className="h-5 w-2/3" />
                      <Skeleton className="h-4 w-1/2" />
                    </div>
                  </div>
                ))
              : (featured.data ?? []).slice(0, 3).map((resource) => (
                  <ResourceCard key={resource.id} resource={resource} />
                ))}
          </div>
          {featured.isError ? (
            <p className="mt-6 rounded-xl border border-danger/20 bg-danger/10 px-4 py-3 text-sm text-danger">
              Resources are unavailable right now. Start the backend on port 3000 or enable mock mode.
            </p>
          ) : null}
        </div>
      </section>

      <section ref={trustRef} className="container-page py-20 sm:py-24">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="eyebrow">Why it feels different</p>
            <h2 className="mt-3 text-4xl sm:text-5xl">Motion that explains the state.</h2>
            <p className="mt-4 max-w-xl text-muted">
              A slot pops when selected, shakes when it is taken, and the confirm button moves
              through idle, pending and success. Nothing animates without a reason — and everything
              respects reduced motion.
            </p>
            <div className="mt-8 grid grid-cols-3 gap-4">
              {[
                { value: '1', label: 'perfectly safe booking winner' },
                { value: '0', label: 'duplicate confirmations' },
                { value: '100%', label: 'reduced-motion support' },
              ].map((stat) => (
                <div key={stat.label}>
                  <p className="font-display text-4xl font-semibold">{stat.value}</p>
                  <p className="mt-1 text-xs leading-snug text-muted">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="card-surface space-y-4 p-6">
            {[
              { icon: Users, title: 'Owner or admin', copy: 'Only the person who booked can change it.' },
              { icon: Clock3, title: '2-hour cutoff', copy: 'Cancellations close before the appointment.' },
              { icon: MousePointerClick, title: 'Idempotent retries', copy: 'The same confirm click never creates two bookings.' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex gap-3 rounded-xl border border-line p-4">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface-2 text-accent">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{item.title}</p>
                    <p className="text-xs text-muted">{item.copy}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="container-page pb-8">
        <div className="relative overflow-hidden rounded-3xl bg-ink px-6 py-14 text-center text-bg sm:px-12">
          <div className="absolute -left-16 top-0 h-56 w-56 rounded-full bg-accent/40 blur-3xl" />
          <div className="absolute -right-16 bottom-0 h-56 w-56 rounded-full bg-[#f59e0b]/20 blur-3xl" />
          <div className="relative mx-auto max-w-2xl">
            <h2 className="text-4xl sm:text-5xl">Your next appointment is waiting.</h2>
            <p className="mt-4 text-bg/75">
              Browse availability, pick a time, and get an email you can trust.
            </p>
            <Link to="/resources" className="mt-8 inline-block">
              <Button size="lg" variant="secondary">Browse resources <ArrowRight className="h-4 w-4" /></Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
