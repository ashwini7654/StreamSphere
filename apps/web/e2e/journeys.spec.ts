import { expect, test } from '@playwright/test';

test.describe('StreamSphere Core E2E Journeys', () => {
  test('1. Public discovery -> browse/search -> content detail without forced login', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'StreamSphere' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Browse Catalog/i })).toBeVisible();

    await page.getByRole('link', { name: /Browse Catalog/i }).click();
    await expect(page).toHaveURL(/\/browse/);
    await expect(page.getByRole('heading', { name: 'Browse Catalog' })).toBeVisible();

    const firstCard = page.locator('a[href^="/content/"]').first();
    if ((await firstCard.count()) > 0) {
      await firstCard.click();
      await expect(page).toHaveURL(/\/content\//);
      await expect(page.getByRole('button', { name: /Play/i })).toBeVisible();
    }
  });

  test('2. Auth flow validation and sign-in redirect', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/email/i).fill('invalid-email');
    await page.getByLabel(/password/i).fill('123');
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page.getByText(/valid email address/i)).toBeVisible();

    await page.getByLabel(/email/i).fill('viewer@streamsphere.local');
    await page.getByLabel(/password/i).fill('StreamSphereDev!2026');
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page).toHaveURL('/');
  });

  test('3. Playlist create and delete flow', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/email/i).fill('viewer@streamsphere.local');
    await page.getByLabel(/password/i).fill('StreamSphereDev!2026');
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page).toHaveURL('/');

    await page.goto('/playlists');
    const playlistName = `E2E Queue ${Date.now()}`;
    await page.getByPlaceholder(/new playlist name/i).fill(playlistName);
    await page.getByRole('button', { name: /create/i }).click();
    await expect(page.getByText(playlistName)).toBeVisible();

    await page.getByRole('button', { name: `Delete ${playlistName}` }).click();
    await expect(page.getByText(playlistName)).not.toBeVisible();
  });

  test('4. Active vs expired subscriber playback session behavior', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/email/i).fill('support@streamsphere.local');
    await page.getByLabel(/password/i).fill('StreamSphereDev!2026');
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page).toHaveURL('/');

    await page.goto('/content/distributed-systems-at-scale');
    await page.getByRole('button', { name: /Play/i }).click();
    await expect(page.getByText(/Active subscription required/i)).toBeVisible();
  });

  test('5. Role-gated console access check (/studio, /ops, /admin)', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/email/i).fill('viewer@streamsphere.local');
    await page.getByLabel(/password/i).fill('StreamSphereDev!2026');
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page).toHaveURL('/');

    for (const route of ['/studio', '/ops', '/admin']) {
      await page.goto(route);
      await expect(page.getByText(/Access denied/i)).toBeVisible();
    }
  });
});
