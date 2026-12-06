#!/usr/bin/env node
/**
 * Captures every screenshot in this folder from a running DataPro instance.
 *
 *   npm start                       # in one terminal (serves http://127.0.0.1:8080)
 *   npm i -D playwright             # once
 *   npx playwright install chromium # once
 *   node docs/screenshots/capture.mjs
 *
 * Requires: a connection named "Demo SQLite" (SQLite) with the tables
 * `users`, `courses`, `enrollments`, and auth in no-password mode (root).
 *
 * The floating music-player plugin bubble is hidden so it does not cover content.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const BASE = process.env.DATAPRO_BASE_URL ?? 'http://127.0.0.1:8080'
const OUT = path.dirname(fileURLToPath(import.meta.url))
const HIDE_MUSIC_FAB = '[class*="fixed"][class*="rounded-full"][class*="shadow-xl"]{display:none!important}'

const log = (...args) => console.log('·', ...args)

async function hideChrome(page) {
  await page.addStyleTag({ content: HIDE_MUSIC_FAB }).catch(() => {})
}

async function login(page) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
  await page.fill('input[name="username"]', 'root')
  await page.click('button[type="submit"]')
  await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 25000 }).catch(() => {})
  await page.waitForTimeout(1500)
}

async function ensureConnected(page) {
  const menu = page.locator('[aria-label="Aksi koneksi Demo SQLite"]')
  await menu.waitFor({ timeout: 20000 })
  await menu.click()
  await page.waitForTimeout(500)
  const connect = page.locator('text=Hubungkan Koneksi')
  if (await connect.count()) {
    await connect.first().click()
    await page.waitForTimeout(2500)
    log('connection opened')
  } else {
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    log('connection was already open')
  }
}

async function shot(page, name) {
  await page.mouse.move(6, 6)
  await page.waitForTimeout(450)
  await page.screenshot({ path: path.join(OUT, `${name}.png`) })
  log('captured', name)
}

async function runQuery(page, sql, { timeout = 2400 } = {}) {
  const editor = page.locator('.cm-content').first()
  if (!(await editor.count())) return
  await editor.click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(sql)
  await page.waitForTimeout(400)
  const run = page.locator('button', { hasText: /Jalankan/i }).first()
  if (await run.count()) await run.click().catch(() => {})
  await page.waitForTimeout(timeout)
}

const browser = await chromium.launch()

/* ------------------------------------------------ desktop, light */
const desktop = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
  locale: 'id-ID',
})
const page = await desktop.newPage()
await login(page)
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(700)
await ensureConnected(page)

const visit = async (route, wait = 1600) => {
  await page.goto(BASE + route, { waitUntil: 'networkidle' })
  await page.waitForTimeout(wait)
  await hideChrome(page)
}

await visit('/')
await shot(page, 'desktop-01-dashboard')
await visit('/connections')
await shot(page, 'desktop-02-connections')
await visit('/explorer', 2000)
await shot(page, 'desktop-03-explorer')

await page.locator('aside').first().getByText('users', { exact: true }).first().click().catch(() => {})
await page.waitForTimeout(1200)

await visit('/data-browser', 2400)
await shot(page, 'desktop-04-data-browser')
await visit('/structure', 2200)
await shot(page, 'desktop-05-structure')

await visit('/query', 2000)
await runQuery(
  page,
  'SELECT u.full_name, u.role, COUNT(e.id) AS jumlah_kelas\nFROM users u\nLEFT JOIN enrollments e ON e.user_id = u.id\nGROUP BY u.id\nORDER BY jumlah_kelas DESC\nLIMIT 10;',
)
await hideChrome(page)
await shot(page, 'desktop-06-query-workspace')

for (const [name, route, wait] of [
  ['desktop-07-monitoring', '/monitoring', 2600],
  ['desktop-08-backup', '/backup', 1800],
  ['desktop-09-import-export', '/import-export', 1800],
  ['desktop-10-plugins', '/plugins', 1800],
  ['desktop-11-schema-diff', '/schema-diff', 2000],
  ['desktop-12-settings', '/settings', 1800],
  ['desktop-13-users', '/users', 1800],
  ['desktop-14-about', '/about', 1600],
]) {
  await visit(route, wait)
  await shot(page, name)
}
await desktop.close()

/* ------------------------------------------------ desktop, dark */
const dark = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
  locale: 'id-ID',
  colorScheme: 'dark',
})
const darkPage = await dark.newPage()
await login(darkPage)

const darkVisit = async (route, wait = 2000) => {
  await darkPage.goto(BASE + route, { waitUntil: 'networkidle' })
  await darkPage.waitForTimeout(wait)
  await hideChrome(darkPage)
}

await darkVisit('/', 1600)
await shot(darkPage, 'dark-01-dashboard')
await darkVisit('/data-browser', 2400)
await shot(darkPage, 'dark-02-data-browser')
await darkVisit('/query')
await runQuery(darkPage, 'SELECT * FROM courses ORDER BY credits DESC;', { timeout: 2200 })
await hideChrome(darkPage)
await shot(darkPage, 'dark-03-query-workspace')
await dark.close()

/* ------------------------------------------------ mobile */
const mobile = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  locale: 'id-ID',
})
const m = await mobile.newPage()
await m.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
await m.waitForTimeout(1000)
await shot(m, 'mobile-01-login')
await m.fill('input[name="username"]', 'root')
await m.click('button[type="submit"]')
await m.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 25000 }).catch(() => {})
await m.waitForTimeout(1800)

const mVisit = async (route, wait = 1800) => {
  await m.goto(BASE + route, { waitUntil: 'networkidle' })
  await m.waitForTimeout(wait)
  await hideChrome(m)
}

await mVisit('/')
await shot(m, 'mobile-02-dashboard')

await mVisit('/query', 2200)
await runQuery(m, 'SELECT id, full_name, role\nFROM users\nLIMIT 5;')
await hideChrome(m)
await shot(m, 'mobile-03-query-workspace')

await mVisit('/data-browser', 2400)
await shot(m, 'mobile-04-data-browser')
await mVisit('/monitoring', 2600)
await shot(m, 'mobile-05-monitoring')

await mVisit('/', 1500)
await m.click('[aria-label="Buka menu fitur"]')
await m.waitForTimeout(1400)
await shot(m, 'mobile-06-menu-fitur')

await mVisit('/', 1500)
await m.click('[aria-label="Buka sidebar database"]')
await m.waitForTimeout(1600)
await shot(m, 'mobile-07-sidebar-database')
await mobile.close()

await browser.close()
log('done —', fs.readdirSync(OUT).filter((f) => f.endsWith('.png')).length, 'images in', OUT)
