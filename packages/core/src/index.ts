export {
  AdapterRegistry,
  type AdapterFactory,
} from './registry/adapterRegistry.js'
export {
  adapterEntries,
  singletonFactory,
  type AdapterEntry,
} from './adapter-manager/adapterFactory.js'
export {
  CAPABILITY_LABELS,
  CONNECTION_DEFAULTS,
  ENGINE_CAPABILITIES,
  EngineCapabilityError,
  applyEngineDefaults,
  assertCapability,
  capabilitiesOf,
  capabilityMatrix,
  connectionDefaultsFor,
  engineIdsForMode,
  enginesSupporting,
  queryMode,
  sampleQuery,
  sqlDialect,
  supports,
  type CapabilityMatrixRow,
  type ConnectionAuthMode,
  type ConnectionDefaults,
  type ConnectionFormValues,
  type EngineCapability,
  type QueryMode,
  type SqlDialect,
} from './engine/index.js'
export {
  LifecycleManager,
  type LifecycleOptions,
  type LifecycleReport,
  type LifecycleState,
  type LifecycleStep,
  type LifecycleStepOptions,
} from './lifecycle/index.js'

// Query engine — batas waktu, pembatalan, dan pemantauan kueri aktif.
export {
  QueryEngine,
  QueryTimeoutError,
  QueryCancelledError,
  QUERY_TIMEOUT_MIN_MS,
  QUERY_TIMEOUT_MAX_MS,
  QUERY_TIMEOUT_DEFAULT_MS,
  type ActiveQuery,
  type RunQueryParams,
  type CancelOutcome,
  type CancelReason,
  type QueryEngineOptions,
} from './query-engine/index.js'
