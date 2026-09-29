import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cancelBooking, listMyBookings, rescheduleBooking } from '@/lib/api/bookings';
import type { Booking } from '@/lib/api/types';

export const bookingKeys = {
  mine: ['bookings', 'me'] as const,
};

export function useMyBookings() {
  return useQuery({
    queryKey: bookingKeys.mine,
    queryFn: listMyBookings,
    staleTime: 20_000,
  });
}

export function useCancelBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ bookingId, reason }: { bookingId: string; reason?: string }) =>
      cancelBooking(bookingId, reason),
    onMutate: async ({ bookingId }) => {
      await queryClient.cancelQueries({ queryKey: bookingKeys.mine });
      const previous = queryClient.getQueryData<Booking[]>(bookingKeys.mine);
      queryClient.setQueryData<Booking[]>(bookingKeys.mine, (current) =>
        (current ?? []).map((booking) =>
          booking.id === bookingId
            ? { ...booking, status: 'CANCELLED', cancelledAt: new Date().toISOString() }
            : booking,
        ),
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(bookingKeys.mine, context.previous);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: bookingKeys.mine });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'bookings'] });
    },
  });
}

export function useRescheduleBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      bookingId,
      startAt,
      endAt,
    }: {
      bookingId: string;
      startAt: string;
      endAt: string;
    }) => rescheduleBooking(bookingId, startAt, endAt),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: bookingKeys.mine });
      void queryClient.invalidateQueries({ queryKey: ['availability'] });
    },
  });
}
