import type { AvailabilityRuleDto, ResourceDto, ResourceType } from '@app/contracts';

export interface AvailabilityRule {
  dayOfWeek: number;
  start: string;
  end: string;
}

export interface Resource {
  id: string;
  name: string;
  type: ResourceType;
  timezone: string;
  slotMinutes: number;
  maxBookingMinutes: number;
  active: boolean;
  availabilityRules: AvailabilityRule[];
}

export const RESOURCE_REPOSITORY = Symbol('RESOURCE_REPOSITORY');

export interface ResourceRepository {
  findById(id: string): Promise<Resource | null>;
  listActive(): Promise<Resource[]>;
  listAll(): Promise<Resource[]>;
  save(resource: Resource): Promise<Resource>;
}

export function toResourceDto(resource: Resource): ResourceDto {
  return {
    id: resource.id,
    name: resource.name,
    type: resource.type,
    timezone: resource.timezone,
    slotMinutes: resource.slotMinutes,
    maxBookingMinutes: resource.maxBookingMinutes,
    active: resource.active,
    availabilityRules: resource.availabilityRules.map(
      (rule): AvailabilityRuleDto => ({ ...rule }),
    ),
  };
}
