import { Injectable } from '@nestjs/common';
import type { Resource, ResourceRepository } from './resource';

@Injectable()
export class InMemoryResourceRepository implements ResourceRepository {
  private readonly resources = new Map<string, Resource>();

  constructor(seed: Resource[] = []) {
    for (const resource of seed) this.resources.set(resource.id, clone(resource));
  }

  async findById(id: string): Promise<Resource | null> {
    const resource = this.resources.get(id);
    return resource ? clone(resource) : null;
  }

  async listActive(): Promise<Resource[]> {
    return [...this.resources.values()]
      .filter((resource) => resource.active)
      .map((resource) => clone(resource))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async listAll(): Promise<Resource[]> {
    return [...this.resources.values()]
      .map((resource) => clone(resource))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async save(resource: Resource): Promise<Resource> {
    this.resources.set(resource.id, clone(resource));
    return clone(resource);
  }
}

function clone(resource: Resource): Resource {
  return {
    ...resource,
    availabilityRules: resource.availabilityRules.map((rule) => ({ ...rule })),
  };
}
