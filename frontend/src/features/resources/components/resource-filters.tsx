import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { ResourceType } from '@/lib/api/types';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export type TypeFilter = ResourceType | 'ALL';

const filters: { value: TypeFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'DOCTOR', label: 'Clinicians' },
  { value: 'ROOM', label: 'Spaces' },
  { value: 'STYLIST', label: 'Studios' },
];

export function ResourceFilters({
  search,
  onSearch,
  type,
  onType,
  resultCount,
}: {
  search: string;
  onSearch: (value: string) => void;
  type: TypeFilter;
  onType: (value: TypeFilter) => void;
  resultCount: number;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder="Search by name or timezone"
            aria-label="Search resources"
            className="pl-10 pr-10"
          />
          {search ? (
            <button
              type="button"
              onClick={() => onSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-muted hover:bg-surface-2"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter by resource type">
          <SlidersHorizontal className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          {filters.map((filter) => (
            <button
              key={filter.value}
              type="button"
              aria-pressed={type === filter.value}
              onClick={() => onType(filter.value)}
              className={cn(
                'shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition',
                type === filter.value
                  ? 'border-accent bg-accent text-accent-ink'
                  : 'border-line text-muted hover:border-accent/40 hover:text-ink',
              )}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-muted" aria-live="polite">
        {resultCount} {resultCount === 1 ? 'resource' : 'resources'} found
      </p>
    </div>
  );
}
