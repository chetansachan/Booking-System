import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createResource,
  deactivateResource,
  listAllBookings,
  listAllResources,
  updateResource,
} from '@/lib/api/admin';
import type { CreateResourceInput, UpdateResourceInput } from '@/lib/api/types';

export const adminKeys = {
  bookings: ['admin', 'bookings'] as const,
  resources: ['admin', 'resources'] as const,
};

export function useAdminBookings() {
  return useQuery({
    queryKey: adminKeys.bookings,
    queryFn: listAllBookings,
    staleTime: 15_000,
  });
}

export function useAdminResources() {
  return useQuery({
    queryKey: adminKeys.resources,
    queryFn: listAllResources,
    staleTime: 30_000,
  });
}

export function useCreateResource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateResourceInput) => createResource(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.resources });
      void queryClient.invalidateQueries({ queryKey: ['resources'] });
    },
  });
}

export function useUpdateResource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ resourceId, input }: { resourceId: string; input: UpdateResourceInput }) =>
      updateResource(resourceId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.resources });
      void queryClient.invalidateQueries({ queryKey: ['resources'] });
    },
  });
}

export function useDeactivateResource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (resourceId: string) => deactivateResource(resourceId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.resources });
      void queryClient.invalidateQueries({ queryKey: ['resources'] });
    },
  });
}
