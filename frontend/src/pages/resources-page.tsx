import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import { EmptyState, Skeleton } from '@/components/ui/skeleton';
import { ResourceCard } from '@/features/resources/components/resource-card';
import { ResourceFilters, type TypeFilter } from '@/features/resources/components/resource-filters';
import { useResources } from '@/features/resources/hooks';
import { useStaggerIn } from '@/lib/motion/hooks';

export default function ResourcesPage() {
  const [params, setParams] = useSearchParams();
  const resources = useResources();
  const [search, setSearch] = useState(params.get('q') ?? '');
  const type = (params.get('type') as TypeFilter | null) ?? 'ALL';

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (resources.data ?? []).filter((resource) => {
      const matchesType = type === 'ALL' || resource.type === type;
      const matchesTerm =
        !term ||
        resource.name.toLowerCase().includes(term) ||
        resource.timezone.toLowerCase().includes(term);
      return matchesType && matchesTerm;
    });
  }, [resources.data, search, type]);

  const gridRef = useStaggerIn<HTMLDivElement>('.resource-card', [
    filtered.length,
    type,
    search,
  ]);

  const update = (key: 'q' | 'type', value: string) => {
    const next = new URLSearchParams(params);
    if (!value || value === 'ALL') next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  return (
    <div className="container-page py-12 sm:py-16">
      <div className="max-w-2xl">
        <p className="eyebrow">Browse</p>
        <h1 className="mt-3 text-5xl">Find your next appointment.</h1>
        <p className="mt-4 text-muted">
          Availability is calculated in each resource's timezone, with daylight-saving boundaries
          handled by the backend.
        </p>
      </div>

      <div className="mt-8">
        <ResourceFilters
          search={search}
          onSearch={(value) => {
            setSearch(value);
            update('q', value);
          }}
          type={type}
          onType={(value) => update('type', value)}
          resultCount={filtered.length}
        />
      </div>

      {resources.isPending ? (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="card-surface overflow-hidden">
              <Skeleton className="h-40 rounded-none" />
              <div className="space-y-3 p-5">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : resources.isError ? (
        <div className="mt-8">
          <EmptyState
            icon={<SearchX className="h-8 w-8" />}
            title="Could not load resources"
            description="The gateway is not responding. Start the backend or enable mock mode with VITE_USE_MOCKS=true."
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            icon={<SearchX className="h-8 w-8" />}
            title="No resources match"
            description="Try a different search term or clear the type filter."
          />
        </div>
      ) : (
        <div ref={gridRef} className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((resource) => (
            <ResourceCard key={resource.id} resource={resource} />
          ))}
        </div>
      )}
    </div>
  );
}
