import { Inject, Injectable } from '@nestjs/common';
import { DateTime } from 'luxon';
import {
  DomainError,
  type AvailabilityRuleDto,
  type CreateResourceRequest,
  type ResourceDto,
  type ResourceType,
  type UpdateResourceRequest,
  type UserRole,
} from '@app/contracts';
import { newId } from '@app/common';
import {
  RESOURCE_REPOSITORY,
  toResourceDto,
  type Resource,
  type ResourceRepository,
} from './resource';

const RESOURCE_TYPES: readonly ResourceType[] = ['DOCTOR', 'ROOM', 'STYLIST'];

@Injectable()
export class ResourceService {
  constructor(@Inject(RESOURCE_REPOSITORY) private readonly resources: ResourceRepository) {}

  async list(): Promise<ResourceDto[]> {
    const resources = await this.resources.listActive();
    return resources.map(toResourceDto);
  }

  async listAll(role: UserRole): Promise<ResourceDto[]> {
    if (role !== 'ADMIN') {
      throw DomainError.forbidden('Only administrators can list inactive resources');
    }
    const resources = await this.resources.listAll();
    return resources.map(toResourceDto);
  }

  async create(input: CreateResourceRequest): Promise<ResourceDto> {
    this.assertTimezone(input.timezone);
    this.assertRules(input.availabilityRules);

    const resource: Resource = {
      id: newId(),
      name: this.normalizeName(input.name),
      type: this.normalizeType(input.type),
      timezone: input.timezone,
      slotMinutes: this.normalizeSlotMinutes(input.slotMinutes),
      maxBookingMinutes: this.normalizeMaxBookingMinutes(input.maxBookingMinutes),
      active: true,
      availabilityRules: input.availabilityRules.map((rule) => ({ ...rule })),
    };
    await this.resources.save(resource);
    return toResourceDto(resource);
  }

  async update(input: UpdateResourceRequest): Promise<ResourceDto> {
    const existing = await this.getResource(input.resourceId);

    if (input.timezone !== undefined) this.assertTimezone(input.timezone);
    if (input.availabilityRules !== undefined) this.assertRules(input.availabilityRules);

    const updated: Resource = {
      ...existing,
      ...(input.name !== undefined ? { name: this.normalizeName(input.name) } : {}),
      ...(input.type !== undefined ? { type: this.normalizeType(input.type) } : {}),
      ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      ...(input.slotMinutes !== undefined
        ? { slotMinutes: this.normalizeSlotMinutes(input.slotMinutes) }
        : {}),
      ...(input.maxBookingMinutes !== undefined
        ? { maxBookingMinutes: this.normalizeMaxBookingMinutes(input.maxBookingMinutes) }
        : {}),
      ...(input.active !== undefined ? { active: Boolean(input.active) } : {}),
      ...(input.availabilityRules !== undefined
        ? { availabilityRules: input.availabilityRules.map((rule) => ({ ...rule })) }
        : {}),
    };

    await this.resources.save(updated);
    return toResourceDto(updated);
  }

  async deactivate(resourceId: string): Promise<ResourceDto> {
    const existing = await this.getResource(resourceId);
    const updated: Resource = { ...existing, active: false };
    await this.resources.save(updated);
    return toResourceDto(updated);
  }

  private async getResource(resourceId: string): Promise<Resource> {
    const resource = await this.resources.findById(resourceId);
    if (!resource) throw DomainError.notFound(`Resource "${resourceId}" was not found`);
    return resource;
  }

  private assertTimezone(timezone: string): void {
    if (!DateTime.now().setZone(timezone).isValid) {
      throw DomainError.validation(`"${timezone}" is not a valid IANA timezone`);
    }
  }

  private assertRules(rules: AvailabilityRuleDto[]): void {
    if (rules.length === 0) {
      throw DomainError.validation('At least one availability rule is required');
    }
    for (const rule of rules) {
      if (!Number.isInteger(rule.dayOfWeek) || rule.dayOfWeek < 1 || rule.dayOfWeek > 7) {
        throw DomainError.validation('Availability rule dayOfWeek must be between 1 and 7');
      }
      if (rule.start >= rule.end) {
        throw DomainError.validation('Availability rule start must be before end');
      }
    }
  }

  private normalizeName(name: string): string {
    const value = name.trim();
    if (value.length === 0) throw DomainError.validation('name must not be empty');
    return value;
  }

  private normalizeType(type: ResourceType): ResourceType {
    if (!RESOURCE_TYPES.includes(type)) {
      throw DomainError.validation(`type must be one of ${RESOURCE_TYPES.join(', ')}`);
    }
    return type;
  }

  private normalizeSlotMinutes(value: number): number {
    if (!Number.isInteger(value) || value < 5 || value > 240) {
      throw DomainError.validation('slotMinutes must be an integer between 5 and 240');
    }
    return value;
  }

  private normalizeMaxBookingMinutes(value: number): number {
    if (!Number.isInteger(value) || value < 5 || value > 480) {
      throw DomainError.validation('maxBookingMinutes must be an integer between 5 and 480');
    }
    return value;
  }
}
