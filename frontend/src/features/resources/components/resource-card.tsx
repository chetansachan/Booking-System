import { Link } from 'react-router-dom';
import { ArrowUpRight, DoorOpen, Scissors, Stethoscope, Clock3, Globe2 } from 'lucide-react';
import type { Resource, ResourceType } from '@/lib/api/types';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const visuals: Record<
  ResourceType,
  { icon: typeof Stethoscope; gradient: string; label: string }
> = {
  DOCTOR: {
    icon: Stethoscope,
    gradient: 'from-[#dfe7ff] via-[#eef2ff] to-[#f8f5ef] dark:from-[#23214a] dark:via-[#1a1d2b] dark:to-[#171a1f]',
    label: 'Clinician',
  },
  ROOM: {
    icon: DoorOpen,
    gradient: 'from-[#ffe9d6] via-[#fff4e8] to-[#f8f5ef] dark:from-[#3a2618] dark:via-[#241d19] dark:to-[#171a1f]',
    label: 'Space',
  },
  STYLIST: {
    icon: Scissors,
    gradient: 'from-[#e3f6ec] via-[#effaf4] to-[#f8f5ef] dark:from-[#17352a] dark:via-[#17251f] dark:to-[#171a1f]',
    label: 'Studio',
  },
};

export function ResourceVisual({ resource, className }: { resource: Resource; className?: string }) {
  const visual = visuals[resource.type];
  const Icon = visual.icon;
  return (
    <div
      className={cn(
        'relative flex h-40 items-center justify-center overflow-hidden bg-gradient-to-br',
        visual.gradient,
        className,
      )}
      aria-hidden="true"
    >
      <div className="absolute inset-0 bg-grid opacity-[0.35]" />
      <div className="absolute -right-8 -top-10 h-40 w-40 rounded-full bg-white/30 blur-2xl dark:bg-white/5" />
      <div className="relative grid h-20 w-20 place-items-center rounded-2xl border border-white/60 bg-white/55 text-ink shadow-soft backdrop-blur-md dark:border-white/10 dark:bg-white/5">
        <Icon className="h-9 w-9" strokeWidth={1.4} />
      </div>
      <span className="absolute left-4 top-4 rounded-full bg-white/70 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-ink backdrop-blur dark:bg-black/30 dark:text-ink">
        {visual.label}
      </span>
    </div>
  );
}

export function ResourceCard({ resource }: { resource: Resource }) {
  const days = new Set(resource.availabilityRules.map((rule) => rule.dayOfWeek)).size;
  return (
    <Link
      to={`/resources/${resource.id}`}
      className="resource-card group card-surface flex flex-col overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-lift"
    >
      <ResourceVisual resource={resource} />
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold leading-snug">{resource.name}</h3>
            <p className="mt-1 text-sm text-muted">
              {resource.slotMinutes}-minute slots · up to {resource.maxBookingMinutes} min
            </p>
          </div>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line text-muted transition group-hover:border-accent group-hover:text-accent">
            <ArrowUpRight className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-auto flex flex-wrap items-center gap-2 text-xs text-muted">
          <Badge tone="accent">{days} days / week</Badge>
          <span className="inline-flex items-center gap-1">
            <Globe2 className="h-3.5 w-3.5" /> {resource.timezone}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock3 className="h-3.5 w-3.5" /> {resource.slotMinutes} min
          </span>
        </div>
      </div>
    </Link>
  );
}
