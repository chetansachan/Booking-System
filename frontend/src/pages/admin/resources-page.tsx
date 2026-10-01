import { toast } from 'sonner';
import { Power, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { CreateResourceDialog } from '@/features/admin/components/create-resource-dialog';
import {
  useAdminResources,
  useDeactivateResource,
  useUpdateResource,
} from '@/features/admin/hooks';
import { toAppError } from '@/lib/api/errors';

export default function AdminResourcesPage() {
  const resources = useAdminResources();
  const deactivate = useDeactivateResource();
  const update = useUpdateResource();

  function toggle(resourceId: string, active: boolean): void {
    if (active) {
      update.mutate(
        { resourceId, input: { active: true } },
        {
          onSuccess: () => toast.success('Resource reactivated'),
          onError: (error) => toast.error(toAppError(error).message),
        },
      );
    } else {
      deactivate.mutate(resourceId, {
        onSuccess: () => toast.success('Resource deactivated'),
        onError: (error) => toast.error(toAppError(error).message),
      });
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Operations</p>
          <h1 className="mt-2 text-4xl">Resources</h1>
          <p className="mt-2 text-sm text-muted">Control what guests can book and when.</p>
        </div>
        <CreateResourceDialog />
      </header>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="font-semibold">All resources</h2>
          {resources.isFetching ? (
            <RefreshCw className="h-4 w-4 animate-spin text-muted" />
          ) : (
            <span className="text-xs text-muted">{resources.data?.length ?? 0} total</span>
          )}
        </div>

        {resources.isPending ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="h-16" />)}
          </div>
        ) : resources.isError ? (
          <p className="p-6 text-sm text-danger">Could not load resources.</p>
        ) : (resources.data ?? []).length === 0 ? (
          <p className="p-6 text-sm text-muted">No resources yet. Create the first one.</p>
        ) : (
          <div className="divide-y divide-line">
            {resources.data?.map((resource) => (
              <div key={resource.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold">{resource.name}</h3>
                    <Badge tone="accent">{resource.type}</Badge>
                    {resource.active ? <Badge tone="success">Active</Badge> : <Badge>Paused</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {resource.timezone} · {resource.slotMinutes} min slots ·{' '}
                    {resource.availabilityRules.length} rules
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {resource.availabilityRules
                      .map((rule) => `${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][rule.dayOfWeek - 1]} ${rule.start}–${rule.end}`)
                      .join(' · ')}
                  </p>
                </div>
                <Button
                  variant={resource.active ? 'outline' : 'secondary'}
                  size="sm"
                  onClick={() => toggle(resource.id, !resource.active)}
                  loading={
                    (deactivate.isPending && deactivate.variables === resource.id) ||
                    (update.isPending && update.variables?.resourceId === resource.id)
                  }
                >
                  <Power className="h-3.5 w-3.5" />
                  {resource.active ? 'Deactivate' : 'Reactivate'}
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
