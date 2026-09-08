import { Injectable } from '@nestjs/common';
import type { RefreshTokenRecord, RefreshTokenStore } from './refresh-token';

@Injectable()
export class InMemoryRefreshTokenStore implements RefreshTokenStore {
  private readonly tokens = new Map<string, RefreshTokenRecord>();
  private tail: Promise<void> = Promise.resolve();

  async create(record: RefreshTokenRecord): Promise<void> {
    this.tokens.set(record.id, clone(record));
  }

  async findByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    for (const record of this.tokens.values()) {
      if (record.tokenHash === tokenHash) return clone(record);
    }
    return null;
  }

  async rotate(currentId: string, replacement: RefreshTokenRecord, at: Date): Promise<boolean> {
    return this.exclusive(() => {
      const current = this.tokens.get(currentId);
      if (!current || current.revokedAt) return false;

      this.tokens.set(currentId, {
        ...current,
        revokedAt: new Date(at),
        replacedBy: replacement.id,
      });
      this.tokens.set(replacement.id, clone(replacement));
      return true;
    });
  }

  async revoke(id: string, at: Date): Promise<void> {
    await this.exclusive(() => {
      const record = this.tokens.get(id);
      if (!record || record.revokedAt) return;
      this.tokens.set(id, { ...record, revokedAt: new Date(at) });
    });
  }

  async revokeFamily(familyId: string, at: Date): Promise<void> {
    await this.exclusive(() => {
      for (const [id, record] of this.tokens) {
        if (record.familyId === familyId && !record.revokedAt) {
          this.tokens.set(id, { ...record, revokedAt: new Date(at) });
        }
      }
    });
  }

  async listFamily(familyId: string): Promise<RefreshTokenRecord[]> {
    return [...this.tokens.values()]
      .filter((record) => record.familyId === familyId)
      .map(clone);
  }

  private async exclusive<T>(fn: () => T): Promise<T> {
    const previous = this.tail;
    let release!: () => void;
    this.tail = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return fn();
    } finally {
      release();
    }
  }
}

function clone(record: RefreshTokenRecord): RefreshTokenRecord {
  return {
    ...record,
    expiresAt: new Date(record.expiresAt),
    revokedAt: record.revokedAt ? new Date(record.revokedAt) : null,
    createdAt: new Date(record.createdAt),
  };
}
