import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema } from './schemas';

describe('auth schemas', () => {
  it('accepts a valid login', () => {
    expect(loginSchema.safeParse({ email: 'user@example.com', password: 'password1' }).success).toBe(
      true,
    );
  });

  it('rejects a malformed email and a short password', () => {
    const result = loginSchema.safeParse({ email: 'nope', password: 'short' });
    expect(result.success).toBe(false);
    if (!result.success) {
      const fields = result.error.flatten().fieldErrors;
      expect(fields.email).toBeDefined();
      expect(fields.password).toBeDefined();
    }
  });

  it('rejects mismatched registration passwords', () => {
    const result = registerSchema.safeParse({
      displayName: 'Chetan',
      email: 'user@example.com',
      password: 'password1',
      confirmPassword: 'password2',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.flatten().fieldErrors.confirmPassword?.[0]).toBe(
        'Passwords do not match',
      );
    }
  });

  it('accepts a complete registration', () => {
    expect(
      registerSchema.safeParse({
        displayName: 'Chetan',
        email: 'user@example.com',
        password: 'password1',
        confirmPassword: 'password1',
      }).success,
    ).toBe(true);
  });
});
