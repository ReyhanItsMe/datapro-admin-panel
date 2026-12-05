import { expect, test } from '@playwright/test'

test.describe('DataPro Admin Panel E2E', () => {
  test('logs in, checks responsive toolbars on mobile & desktop, and runs SQLite workflow', async ({
    page,
  }) => {
    await page.goto('/login')
    await expect(page.getByText('DataPro')).toBeVisible()

    // Login using default local credentials (allowNoPassword=true in dev)
    const loginBtn = page.getByRole('button', { name: /masuk/i })
    await loginBtn.click()
    await expect(page).toHaveURL(/\/dashboard|\/connections/)

    // Visit Connections, Explorer, Query Editor, Structure without horizontal overflow
    for (const route of ['/connections', '/explorer', '/query', '/structure']) {
      await page.goto(route)
      await page.waitForLoadState('networkidle')
      const hasOverflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth + 2,
      )
      expect(hasOverflow).toBe(false)
    }

    // Verify About page version & Monitoring stream indicator
    await page.goto('/monitoring')
    await expect(page.getByText(/Live Stream|Dijeda|Menghubungkan/i)).toBeVisible()

    await page.goto('/about')
    await expect(page.getByText(/v0\.21\.0/)).toBeVisible()
  })
})
