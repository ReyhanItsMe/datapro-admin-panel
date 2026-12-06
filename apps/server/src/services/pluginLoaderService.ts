import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { Worker } from 'node:worker_threads'
import { PERMISSIONS } from '@datapro/plugin-sdk'
import * as esbuild from 'esbuild'
import type { RuntimeConfig } from '../config/authConfig.js'
import { connectionService } from './connectionService.js'
import { monitoringService } from './monitoringService.js'
import { resolveSafePluginEntryPath } from './pluginSecurityScanner.js'
import type { PluginManifestRecord } from './pluginService.js'
import { resolveStorageDir } from './settingsService.js'

interface CompiledBundleCache {
  key: string
  code: string
}

export interface PluginRouteRequest {
  method: string
  path: string
  query: Record<string, unknown>
  body: unknown
}

const WORKER_SCRIPT = `
'use strict';
const { parentPort, workerData } = require('node:worker_threads');
const vm = require('node:vm');

let nextRpcId = 1;
const pendingRpc = new Map();

parentPort.on('message', (msg) => {
  if (!msg || msg.type !== 'rpc_result') return;
  const entry = pendingRpc.get(msg.id);
  if (!entry) return;
  pendingRpc.delete(msg.id);
  if (msg.ok) {
    entry.resolve(msg.value);
  } else {
    entry.reject(new Error(msg.error || 'Plugin host RPC failed'));
  }
});

function callHost(action, payload) {
  return new Promise((resolve, reject) => {
    const id = nextRpcId++;
    pendingRpc.set(id, { resolve, reject });
    parentPort.postMessage({ type: 'rpc', id, action, payload });
  });
}

(async () => {
  try {
    const { compiledCode, pluginMeta, request } = workerData;

    const ctx = Object.freeze({
      plugin: Object.freeze({
        id: String(pluginMeta.id),
        name: String(pluginMeta.name),
        version: String(pluginMeta.version),
        permissions: Object.freeze([...(pluginMeta.permissions || [])]),
      }),
      log: (level, message) => callHost('log', { level, message }),
      storage: Object.freeze({
        get: (key) => callHost('storage.get', { key }),
        set: (key, value) => callHost('storage.set', { key, value }),
      }),
      db: Object.freeze({
        listConnections: () => callHost('db.listConnections', {}),
        query: (connectionId, sql, database) =>
          callHost('db.query', { connectionId, sql, database }),
      }),
    });

    const moduleObj = { exports: {} };
    const sandbox = {
      module: moduleObj,
      exports: moduleObj.exports,
      console: Object.freeze({
        log: (...args) => callHost('log', { level: 'info', message: args.map(String).join(' ') }),
        warn: (...args) => callHost('log', { level: 'warn', message: args.map(String).join(' ') }),
        error: (...args) => callHost('log', { level: 'error', message: args.map(String).join(' ') }),
      }),
      JSON,
      Math,
      Date,
      Array,
      Object,
      String,
      Number,
      Boolean,
      Map,
      Set,
      Promise,
      URLSearchParams,
      Error,
      TypeError,
      RangeError,
    };

    const vmContext = vm.createContext(sandbox, {
      codeGeneration: { strings: false, wasm: false },
    });

    const script = new vm.Script(compiledCode, {
      filename: pluginMeta.id + '/server.bundle.js',
    });
    script.runInContext(vmContext, { timeout: 1200 });

    const exported =
      moduleObj.exports && moduleObj.exports.default
        ? moduleObj.exports.default
        : moduleObj.exports;

    const normMethod = String(request.method || 'GET').toUpperCase();
    const normPath = request.path.startsWith('/') ? request.path : '/' + request.path;
    const routeKey = normMethod + ' ' + normPath;

    let handler = null;
    if (exported && exported.routes && typeof exported.routes[routeKey] === 'function') {
      handler = exported.routes[routeKey];
    } else if (exported && typeof exported.handle === 'function') {
      handler = exported.handle;
    } else if (typeof exported === 'function') {
      handler = exported;
    }

    if (!handler) {
      parentPort.postMessage({
        type: 'done',
        ok: false,
        statusCode: 404,
        error: 'Route plugin tidak ditemukan: ' + routeKey,
      });
      return;
    }

    const result = await handler(
      Object.freeze({
        method: normMethod,
        path: normPath,
        query: request.query || {},
        body: request.body ?? null,
      }),
      ctx,
    );

    parentPort.postMessage({
      type: 'done',
      ok: true,
      result: result === undefined ? null : JSON.parse(JSON.stringify(result)),
    });
  } catch (err) {
    parentPort.postMessage({
      type: 'done',
      ok: false,
      statusCode: 400,
      error: err && err.message ? String(err.message) : 'Plugin runtime error',
    });
  }
})();
`

const requireFromLoader = createRequire(import.meta.url)

/**
 * Paket workspace yang boleh diimpor plugin. Semuanya **di-bundle** oleh
 * esbuild ke dalam `server.bundle.js` / `client.js`, jadi plugin tetap tidak
 * butuh jaringan saat runtime — sama seperti sebelum SDK ada.
 */
const ALLOWED_WORKSPACE_IMPORT = /^@datapro\/(?:plugin-sdk|ui)(?:\/[\w./-]+)?$/u

let cachedWorkspaceRoots: string[] | null = null

/**
 * Folder paket workspace yang boleh ikut di-bundle ke dalam plugin
 * (`packages/plugin-sdk`, `packages/ui`). Dipakai sebagai batas kedua saat
 * esbuild menelusuri import relatif **di dalam** paket tersebut.
 */
function workspacePackageRoots(): string[] {
  if (cachedWorkspaceRoots) return cachedWorkspaceRoots
  const roots: string[] = []
  for (const specifier of ['@datapro/plugin-sdk', '@datapro/ui']) {
    try {
      const entry = fs.realpathSync(requireFromLoader.resolve(specifier))
      // <paket>/dist/index.js → <paket>
      roots.push(path.dirname(path.dirname(entry)))
    } catch {
      // Paket belum dibangun; plugin akan menerima galat jelas saat bundling.
    }
  }
  cachedWorkspaceRoots = roots
  return roots
}

function isInsideAnyRoot(target: string, roots: readonly string[]): boolean {
  return roots.some(
    (root) => target === root || target.startsWith(`${root}${path.sep}`),
  )
}

function resolveWorkspaceImport(specifier: string): string | null {
  try {
    const real = fs.realpathSync(requireFromLoader.resolve(specifier))
    // Bertahan pada paket di dalam repo (workspace `packages/`), bukan paket
    // npm pihak ketiga yang kebetulan bernama @datapro/*.
    return real.includes(`${path.sep}packages${path.sep}`) ? real : null
  } catch {
    return null
  }
}

function makeContainedImportPlugin(pluginRootAbs: string): esbuild.Plugin {
  const realRoot = fs.realpathSync(pluginRootAbs)
  return {
    name: 'datapro-plugin-containment',
    setup(build) {
      build.onResolve({ filter: /.*/ }, (args) => {
        if (args.kind === 'entry-point') {
          return null
        }
        if (!args.path.startsWith('./') && !args.path.startsWith('../')) {
          if (ALLOWED_WORKSPACE_IMPORT.test(args.path)) {
            const resolved = resolveWorkspaceImport(args.path)
            if (resolved) return { path: resolved }
            return {
              errors: [
                {
                  text: `Paket "${args.path}" tidak ditemukan. Jalankan \`npm run build:packages\` lebih dulu.`,
                },
              ],
            }
          }
          return {
            errors: [
              {
                text: `Import eksternal "${args.path}" dilarang di dalam sandbox plugin. Gunakan @datapro/plugin-sdk atau @datapro/ui.`,
              },
            ],
          }
        }
        const resolvedDir = args.resolveDir || realRoot
        const candidate = path.resolve(resolvedDir, args.path)
        const candidates = [
          candidate,
          `${candidate}.ts`,
          `${candidate}.tsx`,
          `${candidate}.js`,
          `${candidate}.mjs`,
          path.join(candidate, 'index.ts'),
          path.join(candidate, 'index.js'),
        ]
        const found = candidates.find(
          (c) => fs.existsSync(c) && fs.statSync(c).isFile(),
        )
        if (!found) {
          return {
            errors: [
              {
                text: `Modul lokal "${args.path}" tidak ditemukan di folder plugin.`,
              },
            ],
          }
        }
        const realFound = fs.realpathSync(found)
        // Dua batas yang diizinkan: folder plugin itu sendiri, atau paket
        // workspace yang memang boleh dipakai plugin (SDK & UI).
        const allowedRoots = [realRoot, ...workspacePackageRoots()]
        if (!isInsideAnyRoot(realFound, allowedRoots)) {
          return {
            errors: [
              {
                text: `Import "${args.path}" keluar dari folder plugin dan diblokir.`,
              },
            ],
          }
        }
        return { path: realFound }
      })
    },
  }
}

export class PluginLoaderService {
  private bundleCache = new Map<string, CompiledBundleCache>()

  private async compileEntry(
    pluginRootAbs: string,
    entryRelPath: string,
    target: 'server' | 'client',
    pluginId: string,
    codeHash: string,
  ): Promise<string> {
    const cacheId = `${pluginId}:${target}`
    const cacheKey = `${cacheId}:${codeHash}:${entryRelPath}`
    const cached = this.bundleCache.get(cacheId)
    if (cached && cached.key === cacheKey) {
      return cached.code
    }

    const entryAbs = resolveSafePluginEntryPath(pluginRootAbs, entryRelPath)
    const result = await esbuild.build({
      entryPoints: [entryAbs],
      bundle: true,
      write: false,
      platform: target === 'server' ? 'neutral' : 'browser',
      format: target === 'server' ? 'cjs' : 'iife',
      globalName: target === 'client' ? '__DATAPRO_PLUGIN_CLIENT__' : undefined,
      target: ['es2022'],
      minify: false,
      sourcemap: false,
      plugins: [makeContainedImportPlugin(pluginRootAbs)],
    })

    const code = result.outputFiles?.[0]?.text ?? ''
    if (!code) {
      throw new Error(`Hasil kompilasi plugin ${target} kosong.`)
    }
    this.bundleCache.set(cacheId, { key: cacheKey, code })
    return code
  }

  async compileClientBundle(
    plugin: PluginManifestRecord,
    pluginRootAbs: string,
  ): Promise<string> {
    if (!plugin.entry?.client) {
      throw new Error('Plugin ini tidak memiliki entry client.')
    }
    return this.compileEntry(
      pluginRootAbs,
      plugin.entry.client,
      'client',
      plugin.id,
      plugin.security?.codeHash ?? 'nohash',
    )
  }

  private getPluginStorageFile(config: RuntimeConfig, pluginId: string): string {
    const cleanId = pluginId.replace(/[^a-zA-Z0-9_-]/g, '_')
    return path.join(resolveStorageDir(config), 'plugin-data', `${cleanId}.json`)
  }

  private async handleHostRpc(
    config: RuntimeConfig,
    plugin: PluginManifestRecord,
    action: string,
    payload: Record<string, unknown>,
  ): Promise<unknown> {
    const perms = new Set(plugin.permissions)

    if (action === 'log') {
      const level =
        payload.level === 'warn' || payload.level === 'error'
          ? payload.level
          : 'info'
      const msg = String(payload.message ?? '').slice(0, 400)
      if (perms.has(PERMISSIONS.MONITORING_WRITE)) {
        monitoringService.recordLog(level, `plugin:${plugin.id}`, msg)
      }
      return true
    }

    if (action === 'storage.get' || action === 'storage.set') {
      if (!perms.has(PERMISSIONS.STORAGE_PLUGIN)) {
        throw new Error('Permission "storage:plugin" diperlukan.')
      }
      const key = String(payload.key ?? '').trim()
      if (!key || key.length > 120) {
        throw new Error('Key storage plugin tidak valid.')
      }
      const file = this.getPluginStorageFile(config, plugin.id)
      let store: Record<string, unknown> = {}
      if (fs.existsSync(file)) {
        try {
          store = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<
            string,
            unknown
          >
        } catch {
          store = {}
        }
      }
      if (action === 'storage.get') {
        return store[key] ?? null
      }
      store[key] = payload.value ?? null
      const serialized = JSON.stringify(store, null, 2)
      if (Buffer.byteLength(serialized, 'utf8') > 256 * 1024) {
        throw new Error('Kuota storage plugin (256 KB) terlampaui.')
      }
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, `${serialized}\n`, 'utf8')
      return true
    }

    if (action === 'db.listConnections') {
      if (
        !perms.has(PERMISSIONS.METADATA_READ) &&
        !perms.has(PERMISSIONS.QUERY_EXECUTE)
      ) {
        throw new Error('Permission "metadata:read" diperlukan.')
      }
      return connectionService.list(config).map((c) => ({
        id: c.id,
        name: c.name,
        engine: c.engine,
        database: c.database,
        status: c.status,
      }))
    }

    if (action === 'db.query') {
      const canRead = perms.has(PERMISSIONS.METADATA_READ)
      const canExec = perms.has(PERMISSIONS.QUERY_EXECUTE)
      if (!canRead && !canExec) {
        throw new Error('Permission "query:execute" atau "metadata:read" diperlukan.')
      }
      const connectionId = String(payload.connectionId ?? '')
      const sql = String(payload.sql ?? '').trim()
      const database =
        typeof payload.database === 'string' ? payload.database : undefined

      if (!canExec && !/^(select|show|describe|explain|pragma)\b/i.test(sql)) {
        throw new Error(
          'Plugin hanya memiliki izin "metadata:read" (khusus kueri baca SELECT/PRAGMA/SHOW).',
        )
      }

      const { adapter, record } = connectionService.getConnectedAdapter(
        config,
        connectionId,
      )
      return adapter.executeQuery(record.id, sql, { database, limit: 200 })
    }

    throw new Error(`Host RPC action tidak dikenal: ${action}`)
  }

  async executeServerRoute(
    config: RuntimeConfig,
    plugin: PluginManifestRecord,
    pluginRootAbs: string,
    request: PluginRouteRequest,
  ): Promise<{ statusCode: number; data: unknown }> {
    if (!plugin.entry?.server) {
      throw new Error('Plugin ini tidak memiliki entry server.')
    }

    const compiledCode = await this.compileEntry(
      pluginRootAbs,
      plugin.entry.server,
      'server',
      plugin.id,
      plugin.security?.codeHash ?? 'nohash',
    )

    return new Promise((resolve, reject) => {
      const worker = new Worker(WORKER_SCRIPT, {
        eval: true,
        workerData: {
          compiledCode,
          pluginMeta: {
            id: plugin.id,
            name: plugin.name,
            version: plugin.version,
            permissions: plugin.permissions,
          },
          request,
        },
        resourceLimits: {
          maxOldGenerationSizeMb: 64,
          maxYoungGenerationSizeMb: 16,
        },
      })

      let settled = false
      const timeoutId = setTimeout(() => {
        if (settled) return
        settled = true
        void worker.terminate()
        reject(
          Object.assign(
            new Error('Eksekusi plugin melebihi batas waktu sandbox (2 detik).'),
            { statusCode: 408 },
          ),
        )
      }, 2000)

      worker.on('message', (msg: unknown) => {
        if (!msg || typeof msg !== 'object') return
        const payload = msg as Record<string, unknown>

        if (payload.type === 'rpc') {
          const rpcId = payload.id
          const action = String(payload.action ?? '')
          const rpcPayload =
            payload.payload && typeof payload.payload === 'object'
              ? (payload.payload as Record<string, unknown>)
              : {}
          void this.handleHostRpc(config, plugin, action, rpcPayload)
            .then((value) => {
              if (!settled) {
                worker.postMessage({ type: 'rpc_result', id: rpcId, ok: true, value })
              }
            })
            .catch((err: unknown) => {
              if (!settled) {
                worker.postMessage({
                  type: 'rpc_result',
                  id: rpcId,
                  ok: false,
                  error: err instanceof Error ? err.message : 'RPC error',
                })
              }
            })
          return
        }

        if (payload.type === 'done') {
          if (settled) return
          settled = true
          clearTimeout(timeoutId)
          void worker.terminate()
          if (payload.ok) {
            resolve({ statusCode: 200, data: payload.result ?? null })
          } else {
            const err = Object.assign(
              new Error(String(payload.error ?? 'Plugin runtime error')),
              {
                statusCode:
                  typeof payload.statusCode === 'number'
                    ? payload.statusCode
                    : 400,
              },
            )
            reject(err)
          }
        }
      })

      worker.on('error', (err) => {
        if (settled) return
        settled = true
        clearTimeout(timeoutId)
        reject(err)
      })

      worker.on('exit', (code) => {
        if (settled) return
        settled = true
        clearTimeout(timeoutId)
        if (code !== 0) {
          reject(new Error(`Plugin sandbox worker keluar dengan kode ${code}.`))
        }
      })
    })
  }
}

export const pluginLoaderService = new PluginLoaderService()
