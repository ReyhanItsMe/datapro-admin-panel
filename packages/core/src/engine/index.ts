export {
  CAPABILITY_LABELS,
  ENGINE_CAPABILITIES,
  EngineCapabilityError,
  assertCapability,
  capabilitiesOf,
  capabilityMatrix,
  enginesSupporting,
  supports,
  type CapabilityMatrixRow,
  type EngineCapability,
} from './capabilities.js'
export {
  CONNECTION_DEFAULTS,
  applyEngineDefaults,
  connectionDefaultsFor,
  type ConnectionAuthMode,
  type ConnectionDefaults,
  type ConnectionFormValues,
} from './defaults.js'
export {
  engineIdsForMode,
  queryMode,
  sampleQuery,
  sqlDialect,
  type QueryMode,
  type SqlDialect,
} from './dialect.js'
