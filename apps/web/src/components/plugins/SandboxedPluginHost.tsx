import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Loader2, ShieldCheck } from 'lucide-react'
import { themeCssVariables, themeTokens } from '@datapro/ui/themes'
import { ApiClientError } from '../../services/apiClient'
import { pluginsService } from '../../services/dataproService'
import { selectResolvedTheme, useThemeStore } from '../../stores/themeStore'
import { useToastStore } from '../../stores/toastStore'
import type { PluginManifestDto } from '../../types/api'

interface SandboxedPluginHostProps {
  plugin: PluginManifestDto
}

function buildSandboxSrcDoc(params: {
  plugin: PluginManifestDto
  theme: 'light' | 'dark'
  bundleCode: string
}): string {
  const tokens = themeTokens[params.theme]

  const safeContext = JSON.stringify({
    pluginId: params.plugin.id,
    theme: params.theme,
    permissions: params.plugin.permissions,
  }).replace(/</g, '\\u003c')

  const escapedBundle = params.bundleCode.replace(
    /<\/script/gi,
    '<\\/script',
  )

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:;" />
  <style>
    * { box-sizing: border-box; }
    :root { ${themeCssVariables(params.theme)} }
    html, body {
      margin: 0;
      padding: 0;
      background: ${tokens.background};
      color: ${tokens.text};
      font-family: ${tokens.fontFamily};
      font-size: ${tokens.fontSizeBase};
    }
  </style>
</head>
<body>
  <div id="datapro-plugin-root"></div>
  <script>
    (function () {
      var ctx = ${safeContext};
      var nextMsgId = 1;
      var pending = Object.create(null);

      window.addEventListener('message', function (ev) {
        if (ev.source !== window.parent || !ev.data || ev.data.type !== 'datapro:rpc_result') return;
        var entry = pending[ev.data.id];
        if (!entry) return;
        delete pending[ev.data.id];
        if (ev.data.ok) entry.resolve(ev.data.data);
        else entry.reject(new Error(ev.data.error || 'Plugin RPC gagal'));
      });

      window.DataProPlugin = Object.freeze({
        getContext: function () {
          return JSON.parse(JSON.stringify(ctx));
        },
        api: function (subPath, options) {
          return new Promise(function (resolve, reject) {
            var id = nextMsgId++;
            pending[id] = { resolve: resolve, reject: reject };
            window.parent.postMessage({
              type: 'datapro:api',
              pluginId: ctx.pluginId,
              id: id,
              subPath: String(subPath || '/'),
              method: options && options.method ? String(options.method) : 'GET',
              body: options ? options.body : undefined
            }, '*');
          });
        },
        toast: function (title, variant) {
          window.parent.postMessage({
            type: 'datapro:toast',
            pluginId: ctx.pluginId,
            title: String(title || ''),
            variant: variant || 'info'
          }, '*');
        },
        mount: function (renderFn) {
          var root = document.getElementById('datapro-plugin-root');
          if (typeof renderFn === 'function' && root) {
            renderFn(root);
          }
        }
      });
    })();
  </script>
  <script>
${escapedBundle}
  </script>
</body>
</html>`
}

export function SandboxedPluginHost({ plugin }: SandboxedPluginHostProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const resolvedTheme = useThemeStore(selectResolvedTheme)
  const pushToast = useToastStore((state) => state.pushToast)

  const [bundleCode, setBundleCode] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    pluginsService
      .fetchClientBundle(plugin.id)
      .then((code) => {
        if (!cancelled) {
          setBundleCode(code)
          setErrorMsg(null)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setBundleCode(null)
          setErrorMsg(
            err instanceof Error ? err.message : 'Gagal memuat UI plugin.',
          )
        }
      })
    return () => {
      cancelled = true
    }
  }, [plugin.id, plugin.security?.codeHash])

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const iframeWindow = iframeRef.current?.contentWindow
      if (!iframeWindow || event.source !== iframeWindow) return
      const payload = event.data as Record<string, unknown> | null
      if (!payload || payload.pluginId !== plugin.id) return

      if (payload.type === 'datapro:toast') {
        const variant =
          payload.variant === 'success' || payload.variant === 'error'
            ? payload.variant
            : 'info'
        pushToast({
          title: String(payload.title ?? plugin.name).slice(0, 120),
          variant,
        })
        return
      }

      if (payload.type === 'datapro:api') {
        const rpcId = payload.id
        const subPath = String(payload.subPath ?? '/')
        const rawMethod = String(payload.method ?? 'GET').toUpperCase()
        const method =
          rawMethod === 'POST' ||
          rawMethod === 'PUT' ||
          rawMethod === 'DELETE'
            ? rawMethod
            : 'GET'

        void pluginsService
          .callRuntime(plugin.id, subPath, {
            method,
            body: payload.body,
          })
          .then((data) => {
            iframeWindow.postMessage(
              { type: 'datapro:rpc_result', id: rpcId, ok: true, data },
              '*',
            )
          })
          .catch((err) => {
            iframeWindow.postMessage(
              {
                type: 'datapro:rpc_result',
                id: rpcId,
                ok: false,
                error:
                  err instanceof ApiClientError
                    ? err.message
                    : err instanceof Error
                      ? err.message
                      : 'Gagal memanggil runtime plugin.',
              },
              '*',
            )
          })
      }
    }

    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [plugin.id, plugin.name, pushToast])

  const srcDoc = useMemo(() => {
    if (!bundleCode) return null
    return buildSandboxSrcDoc({
      plugin,
      theme: resolvedTheme,
      bundleCode,
    })
  }, [plugin, resolvedTheme, bundleCode])

  if (errorMsg) {
    return (
      <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{errorMsg}</span>
      </div>
    )
  }

  if (!srcDoc) {
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-xs text-neutral-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Mengompilasi & memuat sandbox UI plugin...
      </div>
    )
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-[11px] text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
        <span className="flex items-center gap-1.5 font-medium">
          <ShieldCheck className="h-3.5 w-3.5" />
          Isolasi Aktif (`iframe sandbox="allow-scripts"` + Worker/VM)
        </span>
        {plugin.security?.codeHash ? (
          <span className="font-mono text-[10px] opacity-80">
            sha256:{plugin.security.codeHash.slice(0, 10)}
          </span>
        ) : null}
      </div>

      <iframe
        ref={iframeRef}
        title={`Sandbox ${plugin.name}`}
        sandbox="allow-scripts"
        srcDoc={srcDoc}
        className="h-72 w-full rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#141414]"
      />
    </div>
  )
}
