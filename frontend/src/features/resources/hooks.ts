import { useQuery } from '@tanstack/react-query';
import { getAvailability, listResources } from '@/lib/api/resources';

export const resourceKeys = {
  all: ['resources'] as const,
  availability: (resourceId: string, date: string) =>
    ['availability', resourceId, date] as const,
};

export function useResources() {
  return useQuery({
    queryKey: resourceKeys.all,
    queryFn: listResources,
    staleTime: 60_000,
  });
}

export function useAvailability(resourceId: string | undefined, date: string | undefined) {
  return useQuery({
    queryKey: resourceKeys.availability(resourceId ?? '', date ?? ''),
    queryFn: () => getAvailability(resourceId!, date!),
    enabled: Boolean(resourceId && date),
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });
}
