import { expect, test } from '@playwright/test';

test.describe('booking flow (mock API)', () => {
  test('browse, sign in, keep the slot and confirm', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { name: /Book the right person/i })).toBeVisible();
    await page.getByRole('link', { name: /Find a time/i }).click();

    await expect(page.getByRole('heading', { name: /Find your next appointment/i })).toBeVisible();
    await page.getByRole('link', { name: /Dr\. Meera Nair/i }).click();

    await expect(page.getByRole('heading', { name: 'Choose a time' })).toBeVisible();

    // Pick the next date in the strip (today may have no slots for this resource).
    const dates = page.locator('.date-pill');
    await dates.nth(1).click();

    const slot = page.getByRole('radio', { name: /available/i }).first();
    await expect(slot).toBeVisible();
    const slotLabel = await slot.getAttribute('aria-label');
    await slot.click();

    await page.getByRole('button', { name: /Sign in to confirm/i }).click();
    await expect(page.getByRole('heading', { name: /Sign in to keep your time/i })).toBeVisible();

    await page.getByLabel('Email').fill('demo@example.com');
    await page.getByLabel('Password').fill('demo1234');
    await page.getByRole('button', { name: /^Sign in$/ }).click();

    // The selected slot survives the login redirect.
    await expect(page.getByRole('heading', { name: 'Choose a time' })).toBeVisible();
    const selected = page.getByRole('radio', { name: slotLabel ?? /available/i });
    await expect(selected).toBeVisible();
    await page.getByRole('button', { name: /Confirm booking/i }).click();

    await expect(page.getByRole('heading', { name: /You're booked/i })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Confirmation email on its way')).toBeVisible();
  });

  test('admin can see the dashboard', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('admin@example.com');
    await page.getByLabel('Password').fill('admin1234');
    await page.getByRole('button', { name: /^Sign in$/ }).click();
    await page.waitForURL('http://127.0.0.1:5173/');

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: /Welcome back/i })).toBeVisible();
    await expect(page.getByText('Total bookings')).toBeVisible();
  });
});
