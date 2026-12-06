// Catatan: skema manifest (@datapro/plugin-sdk/manifest) sengaja **tidak**
// di-re-export di sini supaya bundle plugin di iframe tidak ikut membawa zod.
export {
  KNOWN_PERMISSIONS,
  PERMISSIONS,
  PERMISSION_DESCRIPTIONS,
  can,
  describePermission,
  isPluginPermission,
  unknownPermissions,
  type PluginPermission,
} from './permissions.js'
export {
  PluginSdkError,
  defineServerPlugin,
  normalizeRouteKey,
  resolveRouteHandler,
  type PluginConnectionSummary,
  type PluginContext,
  type PluginDbApi,
  type PluginLogLevel,
  type PluginRouteHandler,
  type PluginRouteKey,
  type PluginRouteRequest,
  type PluginSelf,
  type PluginServerDefinition,
  type PluginStorageApi,
} from './server/index.js'
export {
  PluginClientError,
  callPluginApi,
  defineClientPlugin,
  getPluginHost,
  hasPermission,
  type PluginApiOptions,
  type PluginClientContext,
  type PluginHostGlobal,
  type PluginMountFunction,
  type PluginTheme,
  type PluginToastVariant,
} from './client/index.js'
