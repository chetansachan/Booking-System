import { Injectable } from '@nestjs/common';
import { EmailAlreadyRegisteredError, type User, type UserRepository } from './user';

@Injectable()
export class InMemoryUserRepository implements UserRepository {
  private readonly users = new Map<string, User>();

  async findByEmail(email: string): Promise<User | null> {
    for (const user of this.users.values()) {
      if (user.email === email) return clone(user);
    }
    return null;
  }

  async findById(id: string): Promise<User | null> {
    const user = this.users.get(id);
    return user ? clone(user) : null;
  }

  async create(user: User): Promise<User> {
    for (const existing of this.users.values()) {
      if (existing.email === user.email) throw new EmailAlreadyRegisteredError(user.email);
    }
    this.users.set(user.id, clone(user));
    return clone(user);
  }
}

function clone(user: User): User {
  return { ...user, createdAt: new Date(user.createdAt) };
}
