import { apiRequest } from './client';
import type {
  Booking,
  CreateResourceInput,
  Resource,
  UpdateResourceInput,
} from './types';

export async function listAllBookings(): Promise<Booking[]> {
  return apiRequest<Booking[]>('/admin/bookings');
}

export async function listAllResources(): Promise<Resource[]> {
  return apiRequest<Resource[]>('/admin/resources');
}

export async function createResource(input: CreateResourceInput): Promise<Resource> {
  return apiRequest<Resource>('/resources', { method: 'POST', body: input });
}

export async function updateResource(
  resourceId: string,
  input: UpdateResourceInput,
): Promise<Resource> {
  return apiRequest<Resource>(`/admin/resources/${resourceId}`, {
    method: 'PATCH',
    body: input,
  });
}

export async function deactivateResource(resourceId: string): Promise<Resource> {
  return apiRequest<Resource>(`/admin/resources/${resourceId}`, { method: 'DELETE' });
}
