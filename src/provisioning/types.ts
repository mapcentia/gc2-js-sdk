/**
 * @author     Martin Høgh <mh@mapcentia.com>
 * @copyright  2013-2026 MapCentia ApS
 * @license    https://opensource.org/license/mit  The MIT License
 */

// ===== Shared enums =====

export type ConstraintType = 'primary' | 'foreign' | 'unique' | 'check';
export type IndexMethod = 'btree' | 'brin' | 'gin' | 'gist' | 'hash';
export type IdentityGeneration = 'always' | 'by default';
export type SequenceDataType = 'smallint' | 'integer' | 'bigint';

// ===== Location response (POST 201 / PATCH 303) =====

export interface LocationResponse {
  location: string;
}

// ===== Schema types =====

export interface CreateSchemaRequest {
  name: string;
  tables?: TableDef[];
  sequences?: SequenceDef[];
}

export interface RenameSchemaRequest {
  name: string;
}

export interface GetSchemaOptions {
  namesOnly?: boolean;
}

export interface SchemaInfo {
  name: string;
  /** Read-only: number of tables and views in the schema. Present also with namesOnly. */
  _table_count: number;
  tables?: TableInfo[];
  sequences?: SequenceInfo[];
}

// ===== Table types (nested in schema) =====

export interface TableDef {
  name: string;
  columns?: ColumnDef[];
  constraints?: ConstraintDef[];
  indices?: IndexDef[];
  comment?: string;
}

export interface TableInfo {
  name: string;
  /** Read-only: what the relation is. */
  _type: 'TABLE' | 'VIEW' | 'MATERIALIZED VIEW';
  /** Read-only: whether change events are enabled for the table. */
  _events: boolean;
  /** Read-only: number of columns. Present also with namesOnly. */
  _column_count: number;
  columns?: ColumnInfo[];
  constraints?: ConstraintInfo[];
  indices?: IndexInfo[];
  comment?: string;
  /**
   * Whether the table is versioned. Not present with namesOnly, nor from a
   * server without versioning in v4. Set with patchTable (database owner only);
   * setting it to false deletes all ended versions.
   */
  versioning?: boolean;
  /**
   * Whether the table has workflow. Not present with namesOnly. Set with
   * patchTable (database owner only); needs versioning.
   */
  workflow?: boolean;
}

export interface GetTableOptions {
  namesOnly?: boolean;
}

// ===== Column types =====

export interface ColumnDef {
  name?: string;
  type?: string;
  is_nullable?: boolean;
  default_value?: string;
  identity_generation?: IdentityGeneration;
  comment?: string;
}

export interface CreateColumnRequest {
  name: string;
  type: string;
  is_nullable?: boolean;
  default_value?: string;
  identity_generation?: IdentityGeneration;
  comment?: string;
}

export interface PatchColumnRequest {
  name?: string;
  type?: string;
  is_nullable?: boolean;
  default_value?: string;
  identity_generation?: IdentityGeneration;
  comment?: string;
}

export interface ColumnInfo {
  name: string;
  type: string;
  is_nullable: boolean;
  default_value: string | null;
  identity_generation?: string | null;
  comment?: string | null;
  _num?: number;
  _typname?: string;
  _is_array?: boolean;
  _character_maximum_length?: number | null;
  _numeric_precision?: number | null;
  _numeric_scale?: number | null;
  _max_bytes?: number;
  _reference?: string[] | null;
  _is_unique?: boolean;
  _is_primary?: boolean;
  _index_method?: string[] | null;
  _checks?: unknown[] | null;
}

// ===== Constraint types =====

export interface ConstraintDef {
  constraint: ConstraintType;
  columns: string[];
  name?: string;
  check?: string;
  referenced_table?: string;
  referenced_columns?: string[];
}

export interface CreateConstraintRequest {
  constraint: ConstraintType;
  columns: string[];
  name?: string;
  check?: string;
  referenced_table?: string;
  referenced_columns?: string[];
}

export interface ConstraintInfo {
  name: string;
  constraint: ConstraintType;
  columns: string[];
  referenced_table?: string;
  referenced_columns?: string[];
  check?: string;
}

// ===== Index types =====

export interface IndexDef {
  columns: string[];
  method?: IndexMethod;
  name?: string;
}

export interface CreateIndexRequest {
  columns: string[];
  method?: IndexMethod;
  name?: string;
}

export interface IndexInfo {
  name: string;
  method: IndexMethod;
  columns: string[];
  unique?: boolean;
}

// ===== Sequence types =====

export interface SequenceDef {
  name: string;
  data_type?: SequenceDataType;
  increment_by?: number;
  min_value?: number;
  max_value?: number;
  start_value?: number;
  cache_size?: number;
  owned_by?: string;
}

export interface CreateSequenceRequest {
  name: string;
  data_type?: SequenceDataType;
  increment_by?: number;
  min_value?: number;
  max_value?: number;
  start_value?: number;
  cache_size?: number;
  owned_by?: string;
}

export interface PatchSequenceRequest {
  name: string;
  data_type?: SequenceDataType;
  increment_by?: number;
  min_value?: number;
  max_value?: number;
  start_value?: number;
  cache_size?: number;
  owned_by?: string;
}

export interface SequenceInfo {
  name: string;
  data_type: SequenceDataType;
  increment_by: number;
  min_value: number;
  max_value: number;
  start_value: number;
  cache_size: number;
  owned_by?: string;
}

// ===== User types =====

export interface CreateUserRequest {
  name: string;
  email: string;
  password: string;
  default_user?: boolean;
  properties?: unknown;
  /** Group memberships (group screen names). */
  user_group?: string[] | null;
}

export interface PatchUserRequest {
  email: string;
  /** Omit to leave the password unchanged; sending a value sets it. */
  password?: string;
  default_user?: boolean;
  properties?: unknown;
  /** Group memberships (group screen names); null clears membership. */
  user_group?: string[] | null;
}

export interface UserInfo {
  name: string;
  email: string;
  default_user: boolean;
  /** Group memberships (group screen names). */
  user_group?: string[] | null;
  properties?: unknown;
}

// ===== OAuth Client types =====

export interface CreateClientRequest {
  name: string;
  id?: string;
  description?: string | null;
  redirect_uri?: string[];
  homepage?: string;
  public?: boolean;
  confirm?: boolean;
  two_factor?: boolean;
  allow_signup?: boolean;
  social_signup?: boolean;
}

export interface PatchClientRequest {
  name?: string;
  description?: string | null;
  redirect_uri?: string[];
  homepage?: string;
  public?: boolean;
  confirm?: boolean;
  two_factor?: boolean;
  allow_signup?: boolean;
  social_signup?: boolean;
}

export interface CreateClientResponse {
  location: string;
  secret: string;
}

export interface ClientInfo {
  id: string;
  name: string;
  description: string | null;
  redirect_uri: string[];
  homepage: string;
  public: boolean;
  confirm: boolean;
  two_factor: boolean;
  allow_signup: boolean;
  social_signup: boolean;
}

// ===== Access Rule types =====

export type RuleAccess = 'allow' | 'limit' | 'deny';
export type RuleRequest = 'select' | 'insert' | 'update' | 'delete';
export type RuleService = 'sql' | 'ows' | 'wfst';

export interface CreateRuleRequest {
  access?: RuleAccess;
  filter?: string;
  id?: number;
  iprange?: string;
  priority?: number;
  request?: RuleRequest;
  schema?: string;
  service?: RuleService;
  table?: string;
  username?: string;
}

export interface PatchRuleRequest {
  access?: RuleAccess;
  filter?: string;
  iprange?: string;
  priority?: number;
  request?: RuleRequest;
  schema?: string;
  service?: RuleService;
  table?: string;
  username?: string;
}

export interface RuleInfo {
  id: number;
  access?: RuleAccess;
  filter?: string;
  iprange?: string;
  priority?: number;
  request?: RuleRequest;
  schema?: string;
  service?: RuleService;
  table?: string;
  username?: string;
}

// ===== Privilege types =====

export type PrivilegeLevel = 'none' | 'read' | 'write';

export interface PatchPrivilegeRequest {
  subuser: string;
  privilege: PrivilegeLevel;
}

export interface PrivilegeInfo {
  subuser: string;
  privilege: PrivilegeLevel;
}

// ===== RPC Method types =====

export interface CreateRpcMethodRequest {
  method: string;
  q: string;
  output_format?: string;
  srs?: number;
  type_formats?: Record<string, unknown>;
  type_hints?: Record<string, unknown>;
}

export interface PatchRpcMethodRequest {
  q: string;
  output_format?: string;
  srs?: number;
  type_formats?: Record<string, unknown>;
  type_hints?: Record<string, unknown>;
}

export interface RpcMethodInfo {
  method: string;
  q: string;
  output_format?: string;
  srs?: number;
  type_formats?: Record<string, unknown>;
  type_hints?: Record<string, unknown>;
}

// ===== Function types =====

export type FunctionRuntime = 'nodejs20' | 'python312';
export type FunctionPackage = 'inline' | 'zip';
export type FunctionStatus = 'pending' | 'running' | 'succeeded' | 'failed';
export type FunctionEventOp = 'insert' | 'update' | 'delete';

export interface FunctionTriggers {
  /** Cron expression (five fields). */
  schedule?: string;
  /** Run on row changes to a `schema.table`. */
  event?: { table: string; on?: FunctionEventOp[] };
}

export interface CreateFunctionRequest {
  name: string;
  runtime: FunctionRuntime;
  handler: string;
  /** Inline source, or a base64-encoded zip when `package` is `'zip'`. */
  code: string;
  package?: FunctionPackage;
  env?: Record<string, string>;
  memory_mb?: number;
  timeout_s?: number;
  triggers?: FunctionTriggers;
}

export interface PatchFunctionRequest {
  name?: string;
  runtime?: FunctionRuntime;
  handler?: string;
  code?: string;
  package?: FunctionPackage;
  env?: Record<string, string>;
  memory_mb?: number;
  timeout_s?: number;
  triggers?: FunctionTriggers;
}

export interface FunctionInfo {
  name: string;
  runtime: FunctionRuntime;
  handler: string;
  package: FunctionPackage;
  code: string;
  env?: Record<string, string> | null;
  memory_mb?: number | null;
  timeout_s?: number | null;
  triggers?: FunctionTriggers | null;
  input_schema?: unknown;
  output_schema?: unknown;
  version?: number | null;
  created?: string | null;
  updated?: string | null;
}

/** Result of a synchronous invocation. */
export interface FunctionInvocationResult {
  invocation: string;
  status: FunctionStatus;
  result?: unknown;
  logs?: string | null;
  duration_ms?: number | null;
}

/** 202 response when invoking asynchronously. */
export interface AsyncInvocationAccepted {
  invocation: string;
  status: 'pending';
  _links?: { self: string };
}

/** Result of a dry-run (infers + stores input/output schemas). */
export interface DryRunResult {
  dry_run: true;
  status: FunctionStatus;
  result?: unknown;
  logs?: string | null;
  error?: string | null;
  input_schema?: unknown;
  output_schema?: unknown;
}

/** How an invocation was started: synchronously (waited on) or queued. */
export type FunctionInvocationType = 'sync' | 'async';

/** What started an invocation. */
export type FunctionInvocationTrigger = 'manual' | 'schedule' | 'event';

/**
 * Summary of an invocation as returned by the list endpoints
 * (GET /api/v4/functions/invocations). Carries no request/response/logs —
 * fetch the full record with `getInvocation` for those.
 */
export interface FunctionInvocationSummary {
  invocation: string;
  function: string;
  status: FunctionStatus;
  type: FunctionInvocationType;
  trigger: FunctionInvocationTrigger;
  /** User who started the invocation; null when started by the system. */
  username: string | null;
  error: string | null;
  duration_ms: number | null;
  created: string;
  finished: string | null;
}

/** Filters for `Functions.getInvocations`. All optional. */
export interface GetInvocationsOptions {
  /** Only invocations of this function. */
  function?: string;
  /** Only invocations in this state. */
  status?: FunctionStatus;
  /** Maximum number of invocations to return: 1–1000, server default 100. Values outside the range are rejected with 400. */
  limit?: number;
}

/** A stored invocation record (from GET .../invocations/{id}). */
export interface FunctionInvocationRecord extends FunctionInvocationSummary {
  request?: unknown;
  response?: unknown;
  logs?: string | null;
}

// ===== Metadata types =====

/** Who may access a relation's data through the public services (OWS, WFS, OGC API, SQL, tiles). */
export type MetadataAuthentication = 'Write' | 'Read/write' | 'None';

/**
 * The values a client offers when a column is edited or filtered:
 * `'*'` for all distinct values of the column, an array of values, an object
 * of label => value, or a lookup in another relation
 * (`{ _rel: 'schema.table', _value: 'column', _text: 'column' }`).
 * `null` when not set.
 */
export type MetadataFieldProperties = Record<string, unknown> | unknown[] | '*' | null;

/**
 * Column metadata for patchMetaData. The patch merges per column: sending one
 * setting keeps the others.
 */
export interface MetadataFieldInfo {
  // `null` clears the field; the API accepts it, so allow it here.
  alias?: string | null;
  queryable?: boolean;
  sort_id?: number | null;
  /** The values a client offers when the column is edited or filtered. `null` clears it. Send it only when it changes. */
  properties?: MetadataFieldProperties;
  /** Description of the column. */
  desc?: string | null;
  /** Show the column in mouse-over (hover) info. */
  mouseover?: boolean;
  /** Include the column in free-text search in clients. */
  searchable?: boolean;
  /**
   * Disable filtering on the column in clients: true = NOT filterable.
   */
  filter?: boolean;
  /** Leave the column out of exports/downloads. */
  not_exportable?: boolean;
  /** Offer autocomplete on the column when editing or filtering. */
  autocomplete?: boolean;
  /** Show the column in conflict search results. */
  conflict?: boolean;
  /** Present the value as a link (see link_prefix, link_suffix). */
  link?: boolean;
  /**
   * Hide the column from clients. An ignored column is left out of
   * getMetaDataPublic but stays listed by getMetaData, so it can be switched back.
   */
  ignore?: boolean;
  /** Present the value as an image. */
  image?: boolean;
  /** How clients present the value, for example `plain`, `image` or `video`. */
  content?: string | null;
  /** Text put before the value to make the link. */
  link_prefix?: string | null;
  /** Text put after the value to make the link. */
  link_suffix?: string | null;
  /** Template (Mustache) used to present the value. */
  template?: string | null;
}

export interface MetadataRelationInfo {
  // `null` clears the field; the API accepts it, so allow it here.
  title?: string | null;
  abstract?: string | null;
  group?: string | null;
  sort_id?: number | null;
  tags?: string[] | null;
  properties?: Record<string, unknown> | null;
  /**
   * Per-column OpenSearch mapping overrides (`elasticsearchtype`, `analyzer`,
   * `search_analyzer`, ...), keyed by column name. Replaces the relation's
   * whole block, so send every column that has overrides; `{}` clears them.
   * Takes effect when the search index is rebuilt.
   */
  elasticsearch?: Record<string, unknown> | null;
  fields?: Record<string, MetadataFieldInfo>;
  // --- Relation settings. Only the database owner may send any of them
  // (403 SUPER_USER_ONLY). For the text settings null or "" clears the value.
  /**
   * Who may access the relation's data through the public services.
   * The read-only `_authentication` carries the same value.
   */
  authentication?: MetadataAuthentication;
  /** Whether the relation is served as a layer through OWS (WMS/WFS). */
  enable_ows?: boolean;
  /** Whether features may be edited through WFS-T and the Feature API. */
  editable?: boolean;
  /** Marks the layer as a base layer for clients. */
  base_layer?: boolean;
  /** Legacy flag: clients fetch the layer through the tile cache. */
  tile_cache?: boolean;
  /** Excludes the layer from feature info (click) queries in clients. */
  not_queryable?: boolean;
  /** Leaves the layer out of conflict searches. */
  skip_conflict?: boolean;
  /** Lets clients filter the layer with SQL. */
  enable_sql_filter?: boolean;
  /** Internal note about the relation. */
  note?: string | null;
  /** Link to external metadata about the relation. */
  meta_url?: string | null;
  /** URL of a picture to use as the layer's legend instead of one drawn from its classes. */
  legend_url?: string | null;
  /** Column to use as the feature id in WFS instead of the primary key. */
  feature_id?: string | null;
  /**
   * URL of an external WMS (or a QGIS Server project) that draws the layer
   * instead of MapServer with the layer's classes.
   */
  wms_source?: string | null;
  /** Space separated EPSG codes the external WMS in `wms_source` is offered in. */
  wms_client_epsgs?: string | null;
  /** Path or connection of a raster source for the layer. */
  bitmap_source?: string | null;
  /** Relation whose changes should clear the tile cache of this layer. */
  trigger_table?: string | null;
}

export interface PatchMetadataRequest {
  relations: Record<string, MetadataRelationInfo>;
}

export interface GetMetaDataOptions {
  /** Leave out column restrictions on the returned metadata. Restrictions can be quite extensive. */
  noRestriction?: boolean;
}

/**
 * Column metadata as returned by `getMetaData`. The `_`-prefixed keys are read-only
 * catalog info derived from the database; the rest are the editable metadata.
 */
export interface MetadataField {
  alias?: string | null;
  queryable?: boolean;
  sort_id?: number | null;
  /** The values a client offers when the column is edited or filtered. `null` clears it. Send it only when it changes. */
  properties?: MetadataFieldProperties;
  /** Description of the column. */
  desc?: string | null;
  /** Show the column in mouse-over (hover) info. */
  mouseover?: boolean;
  /** Include the column in free-text search in clients. */
  searchable?: boolean;
  /**
   * Disable filtering on the column in clients: true = NOT filterable.
   */
  filter?: boolean;
  /** Leave the column out of exports/downloads. */
  not_exportable?: boolean;
  /** Offer autocomplete on the column when editing or filtering. */
  autocomplete?: boolean;
  /** Show the column in conflict search results. */
  conflict?: boolean;
  /** Present the value as a link (see link_prefix, link_suffix). */
  link?: boolean;
  /**
   * Hide the column from clients. An ignored column is left out of
   * getMetaDataPublic but stays listed by getMetaData, so it can be switched back.
   */
  ignore?: boolean;
  /** Present the value as an image. */
  image?: boolean;
  /** How clients present the value, for example `plain`, `image` or `video`. */
  content?: string | null;
  /** Text put before the value to make the link. */
  link_prefix?: string | null;
  /** Text put after the value to make the link. */
  link_suffix?: string | null;
  /** Template (Mustache) used to present the value. */
  template?: string | null;
  _type?: string;
  /** The type with its modifiers, e.g. `character varying(255)`. */
  _full_type?: string;
  _character_maximum_length?: number | null;
  _numeric_precision?: number | null;
  _numeric_scale?: number | null;
  _max_bytes?: number | null;
  _restriction?: unknown;
  _is_nullable?: boolean;
  _is_unique?: boolean;
  _default_value?: string | null;
  [key: string]: unknown;
}

/**
 * Relation metadata as returned by `getMetaData` and `getMetaDataPublic`. The
 * `_`-prefixed keys are read-only catalog info. A current server returns every
 * key the route offers, with `null` or `false` for an unset one; older servers
 * omit unset keys, so the keys stay optional here.
 */
export interface MetadataRelation {
  title?: string | null;
  abstract?: string | null;
  group?: string | null;
  sort_id?: number | null;
  tags?: string[] | null;
  properties?: Record<string, unknown> | null;
  elasticsearch?: Record<string, unknown> | null;
  fields: Record<string, MetadataField>;
  // --- Relation settings, only from servers that have them. getMetaDataPublic
  // returns base_layer, not_queryable, skip_conflict, meta_url and legend_url;
  // the rest need a token, and `elasticsearch` is returned with a token only.
  /**
   * Who may access the relation's data through the public services.
   * The read-only `_authentication` carries the same value.
   */
  authentication?: MetadataAuthentication;
  /** Whether the relation is served as a layer through OWS (WMS/WFS). */
  enable_ows?: boolean;
  /** Whether features may be edited through WFS-T and the Feature API. */
  editable?: boolean;
  /** Marks the layer as a base layer for clients. */
  base_layer?: boolean;
  /** Legacy flag: clients fetch the layer through the tile cache. */
  tile_cache?: boolean;
  /** Excludes the layer from feature info (click) queries in clients. */
  not_queryable?: boolean;
  /** Leaves the layer out of conflict searches. */
  skip_conflict?: boolean;
  /** Lets clients filter the layer with SQL. */
  enable_sql_filter?: boolean;
  /** Internal note about the relation. */
  note?: string | null;
  /** Link to external metadata about the relation. */
  meta_url?: string | null;
  /** URL of a picture to use as the layer's legend instead of one drawn from its classes. */
  legend_url?: string | null;
  /** Column to use as the feature id in WFS instead of the primary key. */
  feature_id?: string | null;
  /**
   * URL of an external WMS (or a QGIS Server project) that draws the layer
   * instead of MapServer with the layer's classes. Only returned to the database owner.
   */
  wms_source?: string | null;
  /** Space separated EPSG codes the external WMS in `wms_source` is offered in. Only returned to the database owner. */
  wms_client_epsgs?: string | null;
  /** Path or connection of a raster source for the layer. Only returned to the database owner. */
  bitmap_source?: string | null;
  /** Relation whose changes should clear the tile cache of this layer. Only returned to the database owner. */
  trigger_table?: string | null;
  _uuid?: string;
  _schema?: string;
  _rel?: string;
  _rel_type?: string;
  _pkey?: string | null;
  _geometry_column?: string | null;
  _geom_type?: string | null;
  _coord_dimension?: number | null;
  _srid?: number | null;
  _authentication?: string;
  /** Relations that reference this one, or null when there are none. */
  _children?: unknown[] | null;
  /** Whether versioning is on for the relation. */
  _versioning?: boolean;
  /**
   * Whether QGIS Server draws the layer (from a QML or a QGIS project) instead
   * of MapServer. Returned by both reads.
   */
  _qgis?: boolean;
  [key: string]: unknown;
}

export interface MetadataResponse {
  /** Keyed by schema-qualified relation name. */
  relations: Record<string, MetadataRelation>;
}

/** Form control a meta config field renders as. A `checkboxgroup` stores its selection as one comma separated string. */
export type MetaConfigFieldType = 'text' | 'textarea' | 'checkbox' | 'combo' | 'checkboxgroup';

/** One choice of a `combo` or `checkboxgroup` field. */
export interface MetaConfigFieldValue {
  /** Label shown to the user. */
  name: string;
  /** Value stored in the relation properties. */
  value: string;
}

/** One field of a fieldset. `name` is the key it is stored under in the relation `properties` object. */
export interface MetaConfigField {
  name: string;
  type: MetaConfigFieldType;
  title: string;
  values?: MetaConfigFieldValue[];
  /** Used when the relation has no stored value. A boolean for `checkbox`, a string otherwise. */
  default?: boolean | string;
}

/** A named group of fields, rendered as one fieldset in the relation properties form. */
export interface MetaConfigFieldset {
  fieldsetName: string;
  fields: MetaConfigField[];
}

/**
 * The groups and tags in use on the relations of the database, across every schema.
 * Each list holds a value once, is sorted and has no empty values.
 */
export interface MetaValues {
  groups: string[];
  tags: string[];
}

// ===== File Import types =====

export interface FileUploadOptions {
  chunkSize?: number;
}

export interface FileProcessRequest {
  file: string;
  schema: string;
  import?: boolean;
  append?: boolean;
  truncate?: boolean;
  p_multi?: boolean;
  s_srs?: string;
  t_srs?: string;
  timestamp?: string;
  x_possible_names?: string;
  y_possible_names?: string;
}

export interface FileProcessResponse {
  driver: string;
  count: number;
  geom_type: string;
  index: number;
  name: string;
  has_wkt: boolean;
  auth_str: string;
  error: string;
}

// ===== Layer types =====

export type LayerGeotype = 'Default' | 'POINT' | 'LINE' | 'POLYGON';
export type LayerTileFormat = 'PNG' | 'jpeg_low' | 'jpeg_medium' | 'jpeg_high';
export type LayerCacheType = 'disk' | 'sqlite' | 'mbtiles' | 's3' | 'memcache';
export type LabelPosition = 'auto' | 'ul' | 'uc' | 'ur' | 'cl' | 'cc' | 'cr' | 'll' | 'lc' | 'lr';
export type FontWeight = 'normal' | 'bold' | 'italic' | 'bolditalic';
export type LineCap = 'round' | 'butt' | 'square';
export type GeomTransform = 'bbox' | 'centroid' | 'end' | 'labelpnt' | 'labelpoly' | 'start' | 'vertices';

/** Layer properties (the def JSON). Numeric values are stored as strings, empty string when unset. */
export interface LayerProperties {
  theme_column?: string;
  label_column?: string;
  opacity?: string;
  label_max_scale?: string;
  label_min_scale?: string;
  cluster?: string;
  meta_tiles?: string;
  meta_size?: string;
  meta_buffer?: string;
  ttl?: string;
  auto_expire?: string;
  maxscaledenom?: string;
  minscaledenom?: string;
  symbolscaledenom?: string;
  geotype?: LayerGeotype;
  offsite?: string;
  format?: LayerTileFormat;
  lock?: boolean;
  layers?: string;
  bands?: string;
  cache?: LayerCacheType;
  s3_tile_set?: string;
  label_no_clip?: boolean;
  polyline_no_clip?: boolean;
}

/** Style entry of a class. Property keys follow MapServer STYLE parameters. */
export interface Style {
  id?: string;
  sortid?: number;
  name?: string;
  color?: string;
  width?: string;
  outlinecolor?: string;
  symbol?: string;
  size?: string;
  angle?: string;
  gap?: string;
  opacity?: string;
  pattern?: string;
  linecap?: LineCap;
  geomtransform?: GeomTransform;
  minsize?: string;
  maxsize?: string;
  offsetx?: string;
  offsety?: string;
  polaroffsetr?: string;
  polaroffsetd?: string;
}

/** Label entry of a class. Property keys follow MapServer LABEL parameters. */
export interface Label {
  id?: string;
  sortid?: number;
  name?: string;
  on?: boolean;
  text?: string;
  force?: boolean;
  minscaledenom?: string;
  maxscaledenom?: string;
  position?: LabelPosition;
  size?: string;
  color?: string;
  outlinecolor?: string;
  buffer?: string;
  repeatdistance?: string;
  angle?: string;
  backgroundcolor?: string;
  backgroundpadding?: string;
  offsetx?: string;
  offsety?: string;
  font?: string;
  fontweight?: FontWeight;
  expression?: string;
  maxsize?: string;
  minfeaturesize?: string;
}

/** Class definition with styles and labels. */
export interface LayerClass {
  id?: string;
  name?: string;
  sortid?: number;
  expression?: string;
  styles?: Style[];
  labels?: Label[];
  minscaledenom?: string;
  maxscaledenom?: string;
  leader?: boolean;
  leader_gridstep?: string;
  leader_maxdistance?: string;
  leader_color?: string;
}

/** Layer definition: properties (the def JSON) and classes with styles and labels. */
export interface Layer {
  /** Layer key: schema.table.geometry_column. */
  name: string;
  properties?: LayerProperties;
  classes?: LayerClass[];
  /**
   * The layer's QGIS style (the XML text of a .qml file), or null when it has
   * none. Storing a QML does not by itself change how the layer is drawn;
   * `use_qml` does. Accepted by patchLayer only (not postLayer), and only from
   * the database owner; null or "" removes it and switches `use_qml` off.
   * Always present in getLayer answers from a server that supports it.
   */
  qml?: string | null;
  /**
   * Whether the layer is drawn by QGIS Server with its QML (true) or by
   * MapServer with its classes (false). Switching removes neither. Accepted by
   * patchLayer only (not postLayer), and only from the database owner.
   */
  use_qml?: boolean;
}

export interface GetLayerOptions {
  /** Return only layer keys. */
  namesOnly?: boolean;
}

// ===== Map types =====

/**
 * Per-schema map view configuration: initial center, zoom and extent, and the
 * restricted extent and zoom a client keeps the map within.
 * All coordinates are in EPSG:4326 (longitude/latitude). On PATCH, any subset
 * of the properties may be sent; `null` clears a value.
 */
export interface MapConfig {
  /** Map center as [longitude, latitude]. */
  center?: [number, number] | null;
  /** Initial zoom level. */
  zoom?: number | null;
  /** Map extent as [minx, miny, maxx, maxy] in degrees. */
  extent?: [number, number, number, number] | null;
  /**
   * The area a client should keep the map within, as [minx, miny, maxx, maxy]
   * in degrees, or null for no restriction. Typically used as the map's max bounds.
   * A server without the field rejects it on PATCH (400): send it only when set.
   */
  extent_restrict?: [number, number, number, number] | null;
  /**
   * The lowest zoom a client should allow, going with `extent_restrict`, or
   * null for no restriction. A server without the field rejects it on PATCH (400).
   */
  zoom_restrict?: number | null;
}

// ===== Git Commit types =====

export interface CommitRequest {
  schema: string;
  repo: string;
  message: string;
  meta_query?: string;
}

export interface CommitResult {
  [key: string]: unknown;
}

// ===== Schema tile settings =====

/**
 * Cache backend for a schema's merged tileset. `mbtiles` holds the image
 * tileset only; the `.mvt` tileset then stays in sqlite.
 */
export type SchemaTileCache = 'sqlite' | 'disk' | 'mbtiles' | 'memcache' | 's3';

/** Format of a schema's merged image tileset. The `.mvt` tileset is always MVT and not configurable. */
export type SchemaTileFormat = 'PNG' | 'jpeg_low' | 'jpeg_medium' | 'jpeg_high';

/**
 * Settings to merge into a schema's stored tile settings. Send only the
 * fields you change; an explicit `null` removes a setting, returning it to
 * its default. Unknown fields are rejected with 400.
 */
export interface SchemaTileSettingsInput {
  cache?: SchemaTileCache | null;
  format?: SchemaTileFormat | null;
  /**
   * Seconds a tile stays valid, at least 1; defaults to 60. Values below 30
   * are accepted but behave as 30, because the config generator floors them.
   */
  ttl?: number | null;
  /** Seconds after which an existing tile is refreshed on next access, at least 1. */
  auto_expire?: number | null;
  /** Metatile size N (N x N tiles per WMS request), 1–16; defaults to 3. */
  meta_size?: number | null;
  /** Pixels drawn around each metatile and cropped afterwards, 0–512; defaults to 0. */
  meta_buffer?: number | null;
  /** With cache `s3`, the object-path segment for this schema: letters, digits, dot, dash and underscore, not only dots; at most 255 characters. */
  s3_tile_set?: string | null;
  /** Shown in WMTS capabilities. Defaults to the schema name. At most 255 characters; must not contain `]]>`. */
  title?: string | null;
  /** Shown in WMTS capabilities. At most 2048 characters; must not contain `]]>`. */
  abstract?: string | null;
}

/**
 * A schema's effective tile settings: the stored values laid over the
 * defaults, so a client sees what the config generator will actually do.
 */
export interface SchemaTileSettingsInfo {
  schema: string;
  /** False when the settings are waiting for their schema to come back. */
  schema_exists: boolean;
  cache: SchemaTileCache;
  format: SchemaTileFormat;
  /** The `.mvt` tileset's format: always MVT, reported so a client need not assume it. */
  vector_format: string;
  ttl: number;
  auto_expire: number | null;
  meta_size: number;
  meta_buffer: number;
  s3_tile_set: string | null;
  title: string;
  abstract: string;
  /** Only the settings actually stored — tells "set to 60" apart from "defaults to 60". `{}` when nothing is stored. */
  _stored: { [K in keyof SchemaTileSettingsInput]?: NonNullable<SchemaTileSettingsInput[K]> };
  /**
   * What each patchable setting would be if it were not stored — reported
   * even for a stored field, so a form can show the default beside the
   * value the user is about to clear.
   */
  _defaults: Pick<SchemaTileSettingsInfo, keyof SchemaTileSettingsInput>;
}
