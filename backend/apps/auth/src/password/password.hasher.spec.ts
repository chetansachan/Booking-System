import { PasswordHasher, DUMMY_PASSWORD_HASH } from './password.hasher';

describe('PasswordHasher', () => {
  const hasher = new PasswordHasher();

  it('hashes a password into the versioned scrypt format', async () => {
    const hash = await hasher.hash('correct horse battery staple');

    expect(hash).toMatch(/^scrypt\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
    expect(hash).not.toContain('correct horse battery staple');
  });

  it('verifies the correct password', async () => {
    const hash = await hasher.hash('s3cret-password');

    await expect(hasher.verify('s3cret-password', hash)).resolves.toBe(true);
  });

  it('rejects an incorrect password', async () => {
    const hash = await hasher.hash('s3cret-password');

    await expect(hasher.verify('s3cret-passw0rd', hash)).resolves.toBe(false);
  });

  it('uses a fresh salt for every hash', async () => {
    const first = await hasher.hash('same-password');
    const second = await hasher.hash('same-password');

    expect(first).not.toBe(second);
    await expect(hasher.verify('same-password', first)).resolves.toBe(true);
    await expect(hasher.verify('same-password', second)).resolves.toBe(true);
  });

  it('returns false for malformed stored hashes instead of throwing', async () => {
    await expect(hasher.verify('password', 'plaintext')).resolves.toBe(false);
    await expect(hasher.verify('password', 'scrypt$only-two-parts')).resolves.toBe(false);
    await expect(hasher.verify('password', 'bcrypt$salt$hash')).resolves.toBe(false);
    await expect(hasher.verify('password', 'scrypt$!!!$!!!')).resolves.toBe(false);
  });

  it('never verifies against the dummy hash', async () => {
    await expect(hasher.verify('some-other-password', DUMMY_PASSWORD_HASH)).resolves.toBe(false);
  });
});
