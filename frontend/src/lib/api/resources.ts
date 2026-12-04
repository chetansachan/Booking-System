import { apiRequest } from './client';
import type { Availability, Resource } from './types';

export async function listResources(): Promise<Resource[]> {
  return apiRequest<Resource[]>('/resources', { auth: false });
}

export async function getAvailability(resourceId: string, date: string): Promise<Availability> {
  const query = new URLSearchParams({ date }).toString();
  return apiRequest<Availability>(`/resources/${resourceId}/availability?${query}`, {
    auth: false,
  });
}
