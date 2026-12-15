# SDK

TypeScript/JavaScript client SDK for GC2 (Geo Compute Cloud). It provides:

- Authentication helpers:
    - CodeFlow (OAuth 2.0 Authorization Code + PKCE) for browser apps
    - PasswordFlow for trusted/CLI/server environments
- Data access:
    - Sql: Execute parameterized SQL
    - Rpc: Call JSON-RPC methods
    - createApi: A tiny type-safe helper that maps TypeScript interfaces to JSON‑RPC calls

## Installation

```bash
npm install @mapcentia/gc2-sdk
yarn add @mapcentia/gc2-sdk
pnpm add @mapcentia/gc2-sdk
```  

Or from CDN:

```html
<script src="https://cdn.jsdelivr.net/npm/@mapcentia/gc2-sdk@latest/dist/gc2-sdk.umd.js"></script>
```

Requirements:
- Browser or Node.js 18+ (for global `fetch`).
- An accessible GC2 host URL and client credentials.

ESM import:
```ts
import { CodeFlow, PasswordFlow, Sql, Rpc, createApi, SignUp, createSqlBuilder } from "@mapcentia/gc2-sdk";
import type { RpcRequest, RpcResponse, PgTypes } from "@mapcentia/gc2-sdk";
```

---

## Authentication

The SDK handles token storage and refresh for you.
- Tokens and minimal options are saved to `localStorage` in browsers. In non‑browser environments, an in‑memory store is used for the lifetime of the process.
- Authorization headers are added automatically for Sql/Rpc requests.

### CodeFlow (Browser, OAuth 2.0 Authorization Code + PKCE)

Use this flow in browser applications where you can redirect the user to the GC2 login page.

Required options:
- `host`: Base URL of your GC2 instance, e.g. `https://api.gc2.io`
- `clientId`: OAuth client id configured in GC2
- `redirectUri`: The URL in your app that handles the redirect back from GC2 (must be whitelisted)
- `scope` (optional): Not in use yet, but will be used to request additional permissions from the user.

Example (vanilla JS/TS + SPA):
```ts
import { CodeFlow } from "@mapcentia/gc2-sdk";

const codeFlow = new CodeFlow({
  host: "https://api.gc2.io",
  clientId: "your-client-id",
  redirectUri: window.location.origin + "/auth/callback"
});

// On app startup, call redirectHandle() once to complete a login redirect (if any)
codeFlow.redirectHandle().then((signedIn) => {
  if (signedIn) {
    console.log("User signed in");
  }
});

// Start sign-in when user clicks Login
function onLoginClick() {
  codeFlow.signIn(); // Redirects to GC2 auth page
}

// Sign out (clears tokens/options and redirects to signout endpoint)
function onLogoutClick() {
  codeFlow.signOut();
}
```

Notes:
- `redirectHandle()` detects errors from the auth server, validates `state` (CSRF protection), exchanges the `code` for tokens, performs `PKCE` (Proof Key for Code Exchange), stores tokens and cleans up the URL.
- `signOut()` clears local tokens/options and redirects to the sign-out URL. If you only need to clear local state without redirect, call `codeFlow.clear()`. The sign-out endpoint only returns the user to `redirectUri` when that address is registered as a redirect URI on the OAuth client (or is on a host the server allows); otherwise the user ends up on the server's front page after signing out.

### PasswordFlow (Trusted environments, CLI/Server)

Use only in trusted environments. The user’s database credentials are exchanged directly for tokens.

Required options:
- `host`
- `clientId`
- `username`
- `password`
- `database`

Example (Node.js):
```ts
import { PasswordFlow } from "@mapcentia/gc2-sdk";

const flow = new PasswordFlow({
  host: "https://api.gc2.io",
  clientId: "your-client-id",
  username: "your-username",
  password: "your-password",
  database: "parent-database" // The database to connect to. If superuser, this is the sam as username.
});

await flow.signIn();
// Tokens are now stored; subsequent Sql/Rpc calls will include Authorization header.

// ... your code ...

flow.signOut(); // Clears tokens/options in local storage (no redirect)
```

### GuestFlow (Guest tokens – anonymous access)

Obtain tokens for a database's default user (the sub-user used for anonymous access) without any user credentials. Useful for public apps that need a bearer token for public data. Requires that the database has a default user; `clientSecret` is only needed when the OAuth client is not public.

Required options:
- `host`
- `clientId`
- `database`
- `clientSecret` (only for confidential clients)

Example:
```ts
import { GuestFlow } from "@mapcentia/gc2-sdk";

const flow = new GuestFlow({
  host: "https://api.gc2.io",
  clientId: "your-client-id",
  database: "your-database"
});

await flow.signIn();
// Tokens for the default user are now stored; subsequent Sql/Rpc calls
// include the Authorization header and refresh works as usual.

flow.signOut(); // Clears tokens/options in local storage (no redirect)
```

### SignUp (Browser – Create a new user)

Use this helper in browser applications to redirect the user to the GC2 sign‑up page. 
The user will create an account under a specified parent database/tenant and then be redirected back to your application.

Required options:
- host: Base URL of your GC2 instance, e.g. https://api.gc2.io
- clientId: OAuth client id configured in GC2
- parentDb: The parent/tenant database under which the new user should be created
- redirectUri: URL in your app to return to after sign‑up. Must be registered as a redirect URI on the OAuth client (or be on a host the server allows); otherwise the sign-up page answers "redirect_uri is not allowed"

Example (vanilla JS/TS):
```ts
import { SignUp } from "@mapcentia/gc2-sdk";

const signUp = new SignUp({
  host: "https://api.gc2.io",
  clientId: "your-client-id",
  parentDb: "your-parent-database",
  redirectUri: window.location.origin + "/auth/callback"
});

// Start sign-up when the user clicks "Create account"
function onSignUpClick() {
  signUp.signUp(); // Redirects to GC2 sign-up page
}
```

Notes:
- Default endpoint is {host}/signup/. You can override with authUri if needed.
- After the user completes sign‑up and is redirected back to your app, start your normal sign‑in flow (e.g., CodeFlow. A session is started when the user signed up, so the user will be signed in automatically in the flow.)

## SQL

Execute parameterized SQL against GC2.

- Class: `new Sql()`
- Methods: `exec(request: SqlRequest, options?): Promise<SqlResponse>` and `execRaw(request: SqlRequest, options?): Promise<Response>`
- Endpoint: `POST https://api.gc2.io/api/v4/sql`

> From 0.3.18 a client created without arguments (`new Sql()`, `new Rpc()`, `new Gql()`, ...) looks the host up on every call, so it can be created at module level before the user has signed in. A call made while no host is stored throws `HostNotSetError` instead of sending the request to the app's own origin. In 0.3.17 and earlier, create the client after sign-in or pass one from `createCentiaClient({ baseUrl, auth })`.

Types (simplified):
- `SqlRequest` has:
    - `q`: SQL string, you can use named placeholders like `:a` (server-side feature)
    - `params?`: object with values for placeholders
    - `type_hints?`: optional explicit type hints
    - `type_formats?`: optional per-column format strings
    - `output_format?`: `json` (default), `geojson`, `csv`, `ccsv`, `ndjson`, `excel` or `ogr/<format>`
    - `srs?`: EPSG code of the geometry in the output, as a number (default 4326)
    - `geo_format?`: `'wkt'` or `'geojson'` — how geometry is written in `csv` and `excel`; left out, those formats come without the geometry columns
    - `base64?`: `true` when `q` is base64url encoded
    - `id?`: returned unchanged in the response
- `SqlResponse` has:
    - `schema`: a map of column name -> `{ type: string, array: boolean }`
    - `data`: an array of rows (records)

Example:
```ts
import { Sql } from "@mapcentia/gc2-sdk";

const sql = new Sql();

const payload = {
  a: 1,
  b: "hello",
  c: "3.14",          // numeric/decimal values are strings
  d: ["x", "y"],      // arrays are supported
  e: { nested: [1,2] } // JSON
};

const res = await sql.exec({
  q: "select :a::int as a, :b::varchar as b, :c::numeric as c, :d::varchar[] as d, :e::jsonb as e",
  params: payload,
  type_hints: { d: "varchar[]" } // Arrays are not inferred by default, and must be specified explicitly
});

console.log(res.schema); // { a: {type: 'int4', array: false}, ... }
console.log(res.data);   // [{ a: 1, b: 'hello', c: '3.14', d: ['x','y'], e: {nested:[1,2]} }]
```

Typing the rows:
```ts
import type { PgTypes } from "@mapcentia/gc2-sdk";

interface Row extends PgTypes.DataRow {
  a: number;
  b: Pgtypes.Varchar;
  c: PgTypes.NumericString;
  d: PgTypes.PgArray<Pgtypes.Varchar>;
  e: PgTypes.JsonValue;
}

// res: PgTypes.SqlResponse<Row>
const res = await sql.exec({ q: "...", params: payload }) as PgTypes.SqlResponse<Row>;
```

### Cancelling, timeouts and streaming

`exec` takes an optional `{ signal, timeoutMs }`. An aborted call rejects with the signal's reason (an `AbortError` by default), a timed out one with a `TimeoutError`:

```ts
const controller = new AbortController();
const pending = sql.exec({ q: "select * from my_schema.roads" }, { signal: controller.signal, timeoutMs: 30000 });
controller.abort(); // e.g. when the layer is switched off
```

`exec` returns parsed JSON, so use it with `output_format` `json` (the default) only. For the other formats `execRaw` returns the `Response` without reading its body:

```ts
// ndjson: one GeoJSON feature per line, read as it arrives
const res = await sql.execRaw({ q: "select * from my_schema.roads", output_format: "ndjson", srs: 3857 }, { signal });
const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
let buffer = "";
for (;;) {
  const { done, value } = await reader.read();
  if (done) break;
  const lines = (buffer + value).split("\n");
  buffer = lines.pop()!;
  for (const line of lines) if (line.trim()) addFeature(JSON.parse(line));
}

// A file download
const file = await (await sql.execRaw({ q: "select * from my_schema.roads", output_format: "excel", geo_format: "wkt" })).blob();
```

With `execRaw` the `signal` also cancels the reading of the body, while `timeoutMs` only covers the time until the response starts. A status other than 200 throws `CentiaApiError`. A server rejects body fields it does not know with `400`, and `srs` must be a number.

`SqlNoToken` has the same pair for the token-less route, `postSqlNoToken(database, body, options?)` and `postSqlNoTokenRaw(database, body, options?)`. Neither sends credentials, even when the client has a token. The call is anonymous and follows the relation's `authentication` level: `None` can be read and written, `Write` can be read only, and `Read/write` needs credentials. A refusal is `403`. An unknown database answers `404 DATABASE_NOT_FOUND`.

`signal` and `timeoutMs` are also options of `CentiaHttpClient.request`, `requestFull` and `requestRaw`, and `requestRaw` accepts `POST` with a JSON `body`.

## SQL Builder

Build strongly typed SQL requests from a DB schema so you don't write raw SQL.

- Function: `createSqlBuilder(schema)`
- Types: `DBSchema`, `TableDef`, `ColumnDef`
- Supports: `select` (andWhere/orWhere, andWhereOp/orWhereOp, grouped predicates, orderBy, limit, offset, join, selectFrom), `insert(returning)`, `update(where, returning)`, `delete(where, returning)`
- Produces an object with `toSql(): SqlRequest` which you pass to `new Sql().exec()`

Example:
```ts
import { createSqlBuilder, Sql } from "@mapcentia/gc2-sdk";
import type { DBSchema } from "@mapcentia/gc2-sdk";

// Minimal schema (compatible with schema/schema.json).
const schema = {
  name: "public",
  tables: [
    {
      name: "items",
      columns: [
        { name: "id", _typname: "int4", _is_array: false, is_nullable: false },
        { name: "name", _typname: "varchar", _is_array: false, is_nullable: true },
        { name: "type", _typname: "int4", _is_array: false, is_nullable: true }
      ]
    }
  ]
} as const satisfies DBSchema;

const b = createSqlBuilder(schema);

// SELECT with where/order/limit
const selectReq = b.table("items")
  .select(["id", "name"]) // or omit to select all: .select()
  .andWhere({ type: [1, 2, 3] }) // => "type" = ANY(:param)
  .orderBy([["id","desc"]])
  .limit(10)
  .toSql();

const sql = new Sql();
const rows = (await sql.exec(selectReq)).data;

// INSERT
const insertReq = b.table("items")
  .insert({ id: 10, name: "Thing", type: 1 })
  .returning(["id"])
  .toSql();
await sql.exec(insertReq);

// UPDATE
const updateReq = b.table("items")
  .update({ name: "Updated" })
  .where({ id: 10 })
  .returning(["id","name"])
  .toSql();
await sql.exec(updateReq);

// DELETE
const deleteReq = b.table("items")
  .delete()
  .where({ id: 10 })
  .toSql();
await sql.exec(deleteReq);
```

Notes:
- The builder automatically adds `type_hints` for array parameters (e.g., `int4[]`), as arrays are not inferred by default by the server.
- Value types are inferred from `_typname` and `_is_array`. For `numeric/decimal`, use strings (`NumericString`).
- You can pass the same `SqlRequest` object to `Sql.exec`.

## RPC

Call JSON‑RPC methods exposed by GC2.

- Class: `new Rpc()`
- Method: `call(request: RpcRequest): Promise<RpcResponse>`
- Endpoint: `POST {host}/api/v4/call`

Types (simplified):
- `RpcRequest` has `jsonrpc: "2.0"`, `method`, optional `params`, optional `id`
- `RpcResponse` has `jsonrpc: "2.0"`, `id`, and `result` with `{ schema, data }`

Example:
```ts
import { Rpc } from "@mapcentia/gc2-sdk";

const rpc = new Rpc();

const payload = { a: 1, b: "hello" };

const res = await rpc.call({
  jsonrpc: "2.0",
  method: "typeTest",
  params: payload,
  id: 1
});

console.log(res.result.schema);
console.log(res.result.data); // array of rows
```

Typing the rows:
```ts
import type { PgTypes } from "@mapcentia/gc2-sdk";

interface Row extends PgTypes.DataRow {
  a: number;
  b: string;
}

const res = await rpc.call({ jsonrpc: "2.0", method: "typeTest", params: payload }) as PgTypes.RpcResponse<Row>;
```

## createApi

A tiny helper that builds a Proxy around `Rpc` so you can call `api.someMethod(params)` directly, with TypeScript autocompletion and type‑checking based on your own interface.

Under the hood, each property access becomes a JSON‑RPC call with the property name as the method. The helper returns `result.data` (array of rows) from the RPC response.

Example with typing:
```ts
import { createApi } from "@mapcentia/gc2-sdk";
import type { PgTypes } from "@mapcentia/gc2-sdk";

// Define the shape of your RPC methods and return types
interface MyApi {
  typeTest(params: {
    a: number;
    b: Pgtypes.Varchar;
    c: PgTypes.NumericString;
    d: PgTypes.PgArray<Pgtypes.Varchar>;
    e: PgTypes.JsonValue;
  }): Promise<Array<{
    a: number;
    b: Pgtypes.Varchar;
    c: PgTypes.NumericString;
    d: PgTypes.PgArray<Pgtypes.Varchar>;
    e: PgTypes.JsonValue;
  }>>;
}

const api = createApi<MyApi>();

const rows = await api.typeTest({
  a: 1,
  b: "Hello world",
  c: "3.4",
  d: ["Hello", "world"],
  e: { "x": [1,2,3,4,5,6,7,8,9,10] }
});

console.log(rows); // typed row array
```

Notes:
- `createApi<T>()` relies on naming conventions: the property name is the JSON‑RPC `method` name.
- Each call returns `result.data` from the RPC response (array of rows).

## Layer styling (admin client)

Layer configuration (properties, classes, styles and labels — MapServer-backed cartography) is managed through the admin client:

```ts
import { createCentiaAdminClient } from '@mapcentia/gc2-sdk'

const client = createCentiaAdminClient({
  baseUrl: 'https://example.gc2.io',
  auth: { getAccessToken: async () => token },
})

const layers = client.provisioning.layers

// List layer keys
const names = await layers.getLayer(undefined, { namesOnly: true })

// Read a full layer definition (properties + classes with styles/labels)
const layer = await layers.getLayer('my_schema.my_table.the_geom')

// Update layer properties (key-merge)
await layers.patchLayer('my_schema.my_table.the_geom', {
  name: 'my_schema.my_table.the_geom',
  properties: { opacity: '80', geotype: 'POLYGON' },
})

// Classes, styles and labels have their own CRUD methods
const { location } = await layers.postLayerClass('my_schema.my_table.the_geom', {
  name: 'Roads',
  expression: "[type]='road'",
})
await layers.postStyle('my_schema.my_table.the_geom', 'a1b2c3d4', { color: '#008000', width: '2' })
await layers.postLabel('my_schema.my_table.the_geom', 'a1b2c3d4', { text: '[name]', on: true })
```

### QGIS style (QML)

A layer can carry a QGIS style next to its classes: `qml` holds the XML text of a `.qml` file (or `null`), and `use_qml` decides who draws the layer — QGIS Server with the QML (`true`) or MapServer with the classes (`false`). Storing a QML does not change the drawing by itself, and switching removes neither the QML nor the classes.

```ts
const layer = await layers.getLayer('my_schema.my_table.the_geom')
// { name, properties, classes, qml: string | null, use_qml: boolean }

// Only send the fields when the server returned them — see below
if ('qml' in layer) {
  await layers.patchLayer('my_schema.my_table.the_geom', {
    name: 'my_schema.my_table.the_geom',
    qml: qmlText,
    use_qml: true,
  })
}

// Back to MapServer and the classes; the QML stays stored
await layers.patchLayer('my_schema.my_table.the_geom', { name: 'my_schema.my_table.the_geom', use_qml: false })

// Remove the QML (also switches use_qml off)
await layers.patchLayer('my_schema.my_table.the_geom', { name: 'my_schema.my_table.the_geom', qml: null })
```

- Both fields belong to `patchLayer` only; `postLayer` does not accept them. Absent fields are left alone.
- Only the database owner may send them (`403 SUPER_USER_ONLY`); sub-users can read them.
- A server without QML support rejects the fields with `400`, since v4 rejects unknown body fields. Send them only when `getLayer` returned the `qml` key.
- `patchLayer` errors, thrown as `CentiaApiError`: `400 INVALID_QML` (not well-formed XML), `400 QML_MISSING` (`use_qml: true` without a stored QML), `400 QML_UNSUPPORTED_GEOMETRY` (not a point, line or polygon layer), `409 EXTERNAL_SOURCE` (the layer is drawn from an external WMS or an uploaded QGIS project).
- While `use_qml` is true the layer's classes, styles and labels are not used, and `getLegend` answers one entry with `name: null` and the picture from QGIS.

## Map view configuration (admin client)

Each schema has a map view configuration (initial center, zoom and extent, all in EPSG:3857):

```ts
const maps = client.provisioning.maps

const view = await maps.getMap('my_schema')
// { center: [1386651, 7503372], zoom: 12, extent: [1354000, 7478000, 1419000, 7528000] }

// Only the provided properties are updated; null clears a value
await maps.patchMap('my_schema', { center: [1386651, 7503372], zoom: 12 })
await maps.patchMap('my_schema', { extent: null })

// Keep the map within an area ([minx, miny, maxx, maxy] in EPSG:4326) and above a zoom level
await maps.patchMap('my_schema', { extent_restrict: [8, 54.5, 15.5, 57.5], zoom_restrict: 6 })

// Without a token: the database is in the path. Never sends credentials.
const publicView = await maps.getMapPublic('my_database', 'my_schema')
```

`getMapPublic` returns the same shape as `getMap`. A schema without a stored view answers `null` for every key.

`extent_restrict` and `zoom_restrict` are the area and the lowest zoom a client should keep the map within; `null` means no restriction. A server without the two fields rejects them on `patchMap` with `400`, so send them only when they are set — `patchMap` sends exactly the keys you pass.

## Schema tile settings (admin client)

Configure a schema's merged tileset — `<schema>` and `<schema>.mvt`, drawn from all of the schema's layers at once — with the same settings a single layer has. Super-user only.

```ts
const tiles = client.provisioning.schemaTileSettings

// Effective settings (stored values over the defaults). _stored holds only
// what is actually stored, to tell "set to 60" apart from "defaults to 60".
const s = await tiles.getSchemaTileSettings('dagi')
// { schema: 'dagi', schema_exists: true, cache: 'sqlite', format: 'PNG', vector_format: 'MVT',
//   ttl: 60, meta_size: 3, meta_buffer: 0, ..., _stored: {} }

// Merge: send only what changes; null returns a setting to its default (303)
await tiles.patchSchemaTileSettings('dagi', { cache: 'disk', ttl: 86400, title: null })

// Back to all defaults (204, idempotent)
await tiles.deleteSchemaTileSettings('dagi')
```

`format` is the image tileset's format (`PNG` or `jpeg_low`/`jpeg_medium`/`jpeg_high`); the `.mvt` tileset is always MVT, reported read-only as `vector_format`. PATCH requires the schema to exist (404 `SCHEMA_NOT_FOUND`); GET and DELETE do not, because the settings deliberately survive dropping and re-creating a schema — `schema_exists: false` means they are waiting for it.

**Changing `cache` or `format` does not clear the existing cache.** Tiles already rendered stay in the old backend or format, where they are neither served nor cleaned up. To clear the schema's tileset, pass the bare schema name (or `<schema>.mvt`) to `deleteMapcacheTileset` — see below.

The response also carries `_defaults`: what each patchable setting would be if it were not stored, so a form can show "default is 60" beside a stored value the user is about to clear.

## OGC services (OWS / WFS)

`Ows` and `Wfs` wrap the OGC endpoints and take a `CentiaHttpClient`:

```ts
import { createCentiaClient, Ows, Wfs } from '@mapcentia/gc2-sdk'

const http = createCentiaClient({
  baseUrl: 'https://example.gc2.io',
  auth: { getAccessToken: async () => token },
})

// WFS — all requests target the database-qualified endpoint
const wfs = new Wfs(http)
const capabilities = await wfs.getWfs('my_schema', 'my_database', { REQUEST: 'GetCapabilities' })
const gml = await wfs.getWfs(
  'my_schema',
  'my_database',
  { REQUEST: 'GetFeature', TYPENAME: 'my_table', MAXFEATURES: 100 },
  { srs: 25832 }, // optional output SRID (and optional timeSlice for versioned layers)
)

// WFS-T transactions are posted as XML
await wfs.postWfs('my_schema', 'my_database', '<wfs:Transaction>…</wfs:Transaction>')

// Generic OWS (WMS/WFS/UTFGRID)
const ows = new Ows(http)
const wmsCaps = await ows.getOws('my_schema', 'my_database', { SERVICE: 'WMS', REQUEST: 'GetCapabilities' })
```

One endpoint serves all identities: Bearer token (must match the `database` in the path), HTTP Basic and anonymous. Protected layers challenge token-less requests with HTTP Basic auth. Responses are returned as XML text (or parsed JSON for JSON formats such as UTFGRID). Binary responses like WMS `GetMap` images are not supported by these wrappers.

### MapCache (tiles: WMTS / TMS / WMS / Google Maps)

`Mapcache` wraps the authorizing MapCache proxy. Use `getMapcache` for text responses such as capabilities documents, and `mapcacheUrl` to build tile URL templates for map libraries:

```ts
import { createCentiaClient, Mapcache } from '@mapcentia/gc2-sdk'

const mapcache = new Mapcache(http)

// Capabilities (XML)
const wmtsCaps = await mapcache.getMapcache('my_database', 'wmts/1.0.0/WMTSCapabilities.xml')

// Tile URL template for OpenLayers / MapLibre / Leaflet — {z}/{x}/{y} is preserved
const template = mapcache.mapcacheUrl('my_database', 'tms/1.0.0/my_schema.my_table@g20/{z}/{x}/{y}.png')
```

Cached tiles can be deleted per tileset — optionally scoped by extent and zoom. It requires write/owner authorization for the tileset's layer. A scoped delete runs as a background job (202, `mode: 'seed'`); a full delete wipes the backend store, synchronously for sqlite/mbtiles/bdb (200, `mode: 'wipe'` with `removed`) or in the background for disk (202, `mode: 'wipe'` with `uuid`). s3/memcache reject a full delete with 400 `UNSUPPORTED_BACKEND`; a scoped delete works for every backend. `tileset` may also be a bare schema name or `<schema>.mvt` — the merged per-schema tileset — which requires a super-user (403 `SUPER_USER_ONLY`) and an existing schema (404 `SCHEMA_NOT_FOUND`).

```ts
const result = await mapcache.deleteMapcacheTileset('my_database', 'my_schema.roads', {
  bbox: '890000,7260000,1730000,7870000', // optional, in the grid SRS
  zoom: '0,12',                          // optional, minzoom,maxzoom or a single zoom
  grid: 'g20',                           // optional, defaults to g20
})
if (result.mode === 'seed') {
  // background job: result.uuid, result.pid
} else if ('removed' in result) {
  // wiped synchronously: result.removed
} else {
  // disk wipe running in the background: result.uuid
}
```

The endpoint accepts anonymous, HTTP Basic and Bearer token requests; tile requests are authorized against the tileset's layer. Authorization travels in the `Authorization` header — it cannot be embedded in the URL — so for protected tilesets, inject the header per tile request via the map library's request hook (e.g. MapLibre's `transformRequest` or OpenLayers' `tileLoadFunction`).

## OGC API (Features / Maps)

`Ogc` wraps the RESTful OGC API under `/api/v4/ogc/database/{database}` — OGC API Features (Part 1 Core, Part 2 CRS) for reading features as GeoJSON and OGC API Maps (Part 1 Core) for rendered images. Like `Ows`/`Wfs` it takes a `CentiaHttpClient`; Bearer token, HTTP Basic and anonymous requests are all accepted:

```ts
import { createCentiaClient, Ogc, OGC_CRS84, ogcEpsgCrs } from '@mapcentia/gc2-sdk'

const ogc = new Ogc(http)

const { collections } = await ogc.getCollections('my_database')
const collection = await ogc.getCollection('my_database', 'my_schema.roads') // extent, crs list, links

// GeoJSON items — default page size is 10; follow the `next` link or pass offset
const page = await ogc.getItems<{ gid: number; name: string }>('my_database', 'my_schema.roads', {
  bbox: [9, 55, 10, 56],        // lon/lat in CRS84 (the default bbox-crs)
  crs: ogcEpsgCrs(25832),       // output CRS from the collection's crs list
  limit: 100,
  datetime: '2024-01-01T00:00:00Z', // versioned layers: the version valid at that time
})
page.numberMatched // total; page.numberReturned; page.links (next/prev)

const feature = await ogc.getItem('my_database', 'my_schema.roads', 42)

// Map images are fetched by URL (e.g. an <img> or a map library)
const url = ogc.mapUrl('my_database', 'my_schema.roads', { bbox: [9, 55, 10, 56], width: 512, format: 'png' })
const multi = ogc.datasetMapUrl('my_database', ['my_schema.roads', 'my_schema.buildings'], { width: 512 })
```

CRS values are URIs: `OGC_CRS84` (lon/lat, default) or `ogcEpsgCrs(code)`; note `ogcEpsgCrs(4326)` is lat/lon order per OGC API Features Part 2. A collection that exists but is not readable answers `401` (anonymous) or `403` (no privilege); unknown collections and features are `404` — all thrown as `CentiaApiError`. An unknown database answers `404 DATABASE_NOT_FOUND` (older servers answer `400`). Geofence rules, versioning and workflow are applied server-side.

## Relation metadata

`client.provisioning.metadata` reads the metadata of relations (tables and views): geometry type, SRID, primary key, tags and the fields with their types. There are two reads, returning the same `MetadataResponse`:

```ts
const metadata = client.provisioning.metadata

// With a token: the database comes from the token
const { relations } = await metadata.getMetaData('my_schema.roads')

// Without a token: the database is in the path. Never sends credentials.
const pub = await metadata.getMetaDataPublic('my_database', 'my_schema.roads')
// { relations: { 'my_schema.roads': { _schema: 'my_schema', _rel: 'roads', _geom_type: 'MULTILINESTRING',
//     _srid: 25832, _pkey: 'gid', tags: [...], fields: { gid: { _type: 'integer', ... }, ... } } } }

// A schema, a tag, several at once — or leave the query out for the whole database
await metadata.getMetaDataPublic('my_database', ['my_schema', 'tag:roads'])
await metadata.getMetaDataPublic('my_database')

// Leave out column restrictions
await metadata.getMetaDataPublic('my_database', 'my_schema.roads', { noRestriction: true })
```

`relations` is an object keyed by `schema.table`, not an array. `getMetaDataPublic` returns only relations that are readable without credentials: a protected relation is left out instead of failing the request, so asking for one by name gives `{ relations: {} }`. An unknown database throws `CentiaApiError` (`404 DATABASE_NOT_FOUND`; older servers answer `400`).

`getMetaValues` lists the groups and tags in use on the relations of the database, across every schema — use them as suggestions when setting `group` or `tags`:

```ts
const { groups, tags } = await metadata.getMetaValues()
// { groups: ['Nature', 'Roads'], tags: ['plan', 'water, sewage'] }
```

Each list holds a value once, is sorted and has no empty values. Groups are listed as stored (`Roads` and `roads` are two groups), a tag may contain a comma, and names from schemas the caller has no privileges in are included. In a patch, `title`, `abstract` and `group` take `null` to clear them (a `null` group takes the relation out of its group), and `tags` takes `null` or `[]` to remove them all.

### Relation and column settings

Besides the descriptive metadata (`title`, `abstract`, `group`, `tags`, `properties`, ...), a relation carries settings that decide how it is served, and each column settings for how clients present it. `getMetaData` returns them and `patchMetaData` sets them:

```ts
const { relations } = await metadata.getMetaData('my_schema.roads')
const roads = relations['my_schema.roads']
// { ..., authentication: 'Write', enable_ows: true, editable: true, note: null,
//   fields: { name: { alias: 'Name', searchable: true, ignore: false, ... } } }

// Only send the settings when the server returned them — see below
if ('authentication' in roads) {
  await metadata.patchMetaData({
    relations: {
      'my_schema.roads': {
        authentication: 'Read/write',
        editable: false,
        legend_url: null, // null or '' clears a text setting
        fields: {
          name: { searchable: true, link: true, link_prefix: 'https://example.com/roads/' },
          internal_id: { ignore: true },
        },
      },
    },
  })
}
```

Relation settings:

- `authentication`: `'Write'` (anyone reads, writing needs credentials), `'Read/write'` or `'None'`.
- Booleans: `enable_ows`, `editable`, `base_layer`, `tile_cache`, `not_queryable`, `skip_conflict`, `enable_sql_filter`.
- Text (`string | null`): `note`, `meta_url`, `legend_url`, `feature_id`.
- Text, returned to the database owner only (absent for a sub-user): `wms_source`, `wms_client_epsgs`, `bitmap_source`, `trigger_table`.
- Read-only: `_qgis` (whether QGIS Server draws the layer instead of MapServer), `_versioning` and `_children`.

Column settings, under `fields[column]`:

- Booleans: `mouseover`, `searchable`, `filter`, `not_exportable`, `autocomplete`, `conflict`, `link`, `ignore`, `image`.
- Text (`string | null`): `desc`, `content`, `link_prefix`, `link_suffix`, `template`.

Things to know:

- Only the database owner may send relation settings (`403 SUPER_USER_ONLY`). `getMetaDataPublic` returns `base_layer`, `not_queryable`, `skip_conflict`, `meta_url`, `legend_url` and the read-only keys; the other settings, and `elasticsearch`, need a token. Column settings are returned by both reads.
- A current server returns every key the route offers, with `null` or `false` for an unset one. Older servers leave unset keys out, so the types keep them optional.
- `filter` on a column means "disable filtering": `true` = not filterable.
- A column with `ignore: true` stays listed by `getMetaData`, so it can be switched back, and is left out of `getMetaDataPublic`.
- A patch merges per column: sending one setting keeps the others, and a column patched without `properties` keeps its stored properties.
- A column's `properties` (type `MetadataFieldProperties`) is the values a client offers when the column is edited or filtered: `'*'` for all distinct values of the column, an array of values, an object of label => value, or a lookup `{ _rel: 'schema.table', _value: 'column', _text: 'column' }`. `null` means not set, and sending `null` clears it. Older servers accept only an object and answer `400` on the other forms, so send `properties` only when it changes.
- A server without these settings rejects them with `400`, since v4 rejects unknown body fields. Send them only when `getMetaData` returned them, e.g. when the relation has the key `authentication`.

## Key/value store

`Keyvalue` wraps the `/api/v4/keyvalue` endpoints for storing arbitrary JSON under globally unique keys. It takes a `CentiaHttpClient` and requires a Bearer token:

```ts
import { createCentiaClient, Keyvalue } from '@mapcentia/gc2-sdk'

const kv = new Keyvalue(http)

// Create (201; 409 if the key already exists)
await kv.postKeyvalue('app_settings', { value: { theme: 'dark', user: { name: 'Alice' } }, public: false })

// Read one key — value is returned decoded, and can be typed
const entry = await kv.getKeyvalue<{ theme: string }>('app_settings')
// { id: 1, key: 'app_settings', value: { theme: 'dark', ... }, owner: 'alice', public: false }

// List all keys visible to the caller
const entries = await kv.getKeyvalue()

// Only keys that start with a text (plain text, not a pattern)
const snapshots = await kv.getKeyvalue({ prefix: 'state_snapshot_' })

// Project only named JSON sub-trees of the value (dot notation, result keyed by path)
const { value } = await kv.getKeyvalue('app_settings', ['user.name', 'theme'])
// { 'user.name': 'Alice', theme: 'dark' }

// Partial update of value and/or public flag (303)
await kv.patchKeyvalue('app_settings', { public: true })

// Delete (204)
await kv.deleteKeyvalue('app_settings')
```

`getKeyvaluePublic` reads one key without a token; the database is in the path and no credentials are sent:

```ts
const entry = await kv.getKeyvaluePublic<{ theme: string }>('my_database', 'app_settings')
const { value } = await kv.getKeyvaluePublic('my_database', 'app_settings', ['theme'])
```

Only `public` keys answer (and legacy keys without an owner). A private or unknown key throws `CentiaApiError` `404 KEY_NOT_FOUND`, an unknown database `404 DATABASE_NOT_FOUND`. There is no token-less list and no token-less writing. `prefix` and `getKeyvaluePublic` need a server that has them.

Access model: super users have full CRUD on all keys; sub-users can read their own keys plus all `public` keys, and can only create/update/delete their own. `owner` is always set server-side from the token and cannot be sent in the body; legacy keys without an owner are treated as public and super-owned.

## Vidi configurations

`Configurations` wraps the `/api/v4/configurations` endpoints for managing Vidi configurations. It takes a `CentiaHttpClient`. Management requires a Bearer token from the **database owner** (sub-users get `403 SUPER_USER_ONLY`); the `getPublicConfiguration*` methods read published configurations anonymously and never send a token.

```ts
import { createCentiaClient, Configurations } from '@mapcentia/gc2-sdk'

const configurations = new Configurations(http)

// Create (201) — all four fields are required; the key is generated by the server.
// `body` is JSON *text* that must parse to an object or array.
const { keys } = await configurations.postConfiguration({
  name: 'My map',
  description: 'Configuration for the public map',
  published: true,
  body: JSON.stringify({ brandName: 'My map' }),
})
const key = keys[0] // 'configuration_my_map_673211a0b1c2d312345678'

// List all (published or not), read one, or read several
const all = await configurations.getConfiguration()
const one = await configurations.getConfiguration(key)
const some = await configurations.getConfiguration([key, otherKey])

// Partial update (303) — any subset of the four fields; the key never changes
await configurations.patchConfiguration(key, { published: false })

// Delete one or several (204) — if any key is unknown, nothing is deleted
await configurations.deleteConfiguration([key, otherKey])

// Anonymous reads of published configurations
const published = await configurations.getPublicConfiguration('my_database')
const config = await configurations.getPublicConfiguration('my_database', key)
const vidiConfig = await configurations.getPublicConfigurationBody('my_database', key) // parsed body
const url = configurations.publicConfigurationUrl('my_database', key) // the .json URL Vidi loads
```

Errors are thrown as `CentiaApiError`: unknown key `404 CONFIGURATION_NOT_FOUND` (on the public route also for unpublished ones), unknown database `404 DATABASE_NOT_FOUND`, a `body` that is not JSON text for an object or array `400 INVALID_REQUEST`, missing or unknown fields `400 INPUT_VALIDATION_ERROR`. `null` is rejected in every field.

## Symbols and legends

`Symbols` wraps `/api/v4/symbols`: the built-in MapServer symbols a style's `symbol` can name, with type and points so you can draw a preview. Read only; requires a Bearer token (sub-users allowed).

```ts
import { createCentiaClient, Symbols, Legends, legendImageUrl } from '@mapcentia/gc2-sdk'

const symbols = new Symbols(http)

const all = await symbols.getSymbol()                    // all built-in symbols, in mapfile order
const arrow = await symbols.getSymbol('arrow')           // one object
const some = await symbols.getSymbol(['arrow', 'circle']) // array, in the order asked
// { name: 'arrow', type: 'vector', filled: true, points: [[0, 0.4], [3, 0.4], ...], anchorpoint: [0, 0.5] }
```

`type` is `vector` (`points` is an outline, y grows downwards) or `ellipse` (the first point is the x and y radius). `anchorpoint` is absent on symbols that define none. An unknown name throws `CentiaApiError` `404 SYMBOL_NOT_FOUND`. A style's `symbol` is not limited to this list — it may also be an image URL or a `[column]` reference.

`ServerOptions` wraps `/api/v4/options`: the server settings a map client needs before anyone has signed in. No token is needed and none is sent. It replaces the script `/api/v1/baselayerjs`.

```ts
const options = await new ServerOptions(http).getOptions()
// { base_layers: [{ id: 'osm', name: 'OSM' }, ...], map_attribution: '...', sub_domains_for_tiles: null,
//   open_id: null, client_keys: { bing: null, google: '...', digital_globe: null, here: null },
//   host: 'https://gc2.example.com' }
```

All six keys are always present. A base layer has at least `id` and `name` and may carry more (`db`, `host`, `abstract`, ...). `open_id` is `null` when OpenID Connect is not configured and never holds a client secret. The keys in `client_keys` are the ones the browser itself sends to the provider. `host` is the public address of the server (scheme, host name and port, no trailing slash) as set on the server, never taken from the request, so a client that calls the server on an internal address still gets the public one; it is `null` when the server has no `host` set — use the address you already have then.

`Legends` wraps `/api/v4/legends`: the legend of one or more layers, with a small PNG icon per class. The endpoint accepts a Bearer token, HTTP Basic or no credentials; a token must belong to the `database` in the path (`401 TOKEN_DATABASE_MISMATCH` otherwise). An unknown database answers `404 DATABASE_NOT_FOUND`.

```ts
const legends = new Legends(http)

// Layers as 'schema.table'; a bare 'schema' stands for all layers of that schema
const result = await legends.getLegend('my_database', ['my_schema.roads', 'my_schema.buildings'])
// [{ id: 'my_schema.roads', title: 'Roads', classes: [{ name: 'Motorvej', expression: "[type]='motorvej'", img: 'iVBORw0...' }] }]

for (const layer of result) {
  for (const cls of layer.classes) {
    const src = legendImageUrl(cls.img) // 'data:image/png;base64,...' or null
  }
}
```

The result is always an array and may be empty: a layer the caller may not read, or that does not exist, is left out instead of failing the request. `name` is null for the single picture of a layer whose legend comes from an external source (external WMS, QGIS project or a legend URL); `img` is null when the icon could not be drawn.

## Feature API (GeoJSON)

`Features` wraps the `/api/v4/schemas/{schema}/tables/{table}/features` endpoints for reading and writing table rows as GeoJSON through WFS-T transactions. It takes a `CentiaHttpClient` and requires a Bearer token:

```ts
import { createCentiaClient, Features } from '@mapcentia/gc2-sdk'

const features = new Features(http)

// Get by primary key — one match returns a bare Feature, several a FeatureCollection
const one = await features.getFeature('my_schema', 'my_table', 1)
const many = await features.getFeature('my_schema', 'my_table', [1, 2, 3])

// Reproject the output geometry (default is EPSG:4326, lon/lat)
const projected = await features.getFeature('my_schema', 'my_table', 1, { srs: 25832 })

// Insert from a Feature or FeatureCollection (201; Location points at the new feature(s)).
// A primary-key value in properties is used as the new key; otherwise one is generated.
const { location } = await features.postFeature('my_schema', 'my_table', {
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [10.0, 55.0] },
  properties: { name: 'New point' },
})

// Update (303). Address a single feature by path key, or omit it and let each
// feature carry its primary-key value in properties.
await features.patchFeature('my_schema', 'my_table', {
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [10.1, 55.1] },
  properties: { name: 'Moved point' },
}, { feature: 1 })

// Delete one or more features (204; 404 only when no key matches)
await features.deleteFeature('my_schema', 'my_table', 1)
await features.deleteFeature('my_schema', 'my_table', [1, 2, 3])
```

Each method has a token-less twin that takes the database first and never sends credentials: `getFeaturePublic`, `postFeaturePublic`, `patchFeaturePublic` and `deleteFeaturePublic`.

```ts
const feature = await features.getFeaturePublic('my_database', 'my_schema', 'my_table', 1)
await features.postFeaturePublic('my_database', 'my_schema', 'my_table', { type: 'Feature', geometry, properties: { name: 'a' } })
```

Access follows the layer's `authentication` setting: `None` allows reading and writing, `Write` reading only, `Read/write` nothing. A refusal throws `CentiaApiError` `403 AUTHENTICATION_REQUIRED`. An unknown database is `404 DATABASE_NOT_FOUND`, an unknown table `404 TABLE_NOT_FOUND`. `Location` points at the token-less route.

`srs` on `postFeature`/`patchFeature` declares the SRID of the *incoming* geometry. Reading requires a key — use the SQL or WFS APIs to query whole collections. PUT is not supported.

## Versioning and workflow

A table can keep every version of its features (`versioning`), and on top of that send edits through an approval workflow (`workflow`). Both are switched per table with `patchTable` on the admin client, by the database owner; `getTable` returns the two flags.

```ts
import { createCentiaAdminClient, Workflow } from '@mapcentia/gc2-sdk'

const tables = client.provisioning.tables

const table = await tables.getTable('my_schema', 'roads')
// { name: 'roads', ..., versioning: false, workflow: false }

// Workflow needs versioning; both can be switched on in one request
await tables.patchTable('my_schema', 'roads', { versioning: true, workflow: true })
```

> **Switching off loses data.** `versioning: false` deletes all ended versions and drops the `gc2_version_*` columns — the history is gone. `workflow: false` drops `gc2_status`/`gc2_workflow` and the table's workflow log.

- Database owner only (`403 SUPER_USER_ONLY`), tables only (`409 NOT_A_TABLE`).
- `workflow: true` without versioning: `409 VERSIONING_REQUIRED`. `versioning: false` while workflow stays on: `409 WORKFLOW_ENABLED` — send both as `false`.
- Enabling workflow on a database that has not been migrated: `501 HSTORE_NOT_AVAILABLE`.
- A server without versioning in v4 rejects the two fields with `400`. Send them only when `getTable` returned them.

`Workflow` wraps the roles and the items of a workflow table. It takes a `CentiaHttpClient` and requires a Bearer token. Access to the items is by workflow role, not schema ownership: a sub-user with a role can use them on a table in the owner's schema.

```ts
const workflow = new Workflow(http)

// Roles: 'author' (edits become drafts), 'reviewer', 'publisher', or 'none'.
// Merges with the existing roles; database owner only.
await workflow.patchWorkflowRoles('my_schema', 'roads', [
  { subuser: 'joe', role: 'author' },
  { subuser: 'ann', role: 'reviewer' },
])
const roles = await workflow.getWorkflowRoles('my_schema', 'roads')

// The items the caller can still move forward, newest first
const pending = await workflow.getWorkflowItem('my_schema', 'roads')
// [{ gid: 42, version_gid: 17, status: 1, status_name: 'drafted', operation: 'insert',
//    user: 'joe', author: 'joe', reviewer: null, publisher: null, created: '2026-11-27 10:15:00+00' }]

// Every item, one item, or several
const all = await workflow.getWorkflowItem('my_schema', 'roads', undefined, { all: true })
const one = await workflow.getWorkflowItem('my_schema', 'roads', 42)
const some = await workflow.getWorkflowItem('my_schema', 'roads', [42, 43])

// Approve: signs with the caller's role and sets that role's status. A list is all or nothing.
await workflow.patchWorkflowItem('my_schema', 'roads', [42, 43])

// The log across tables, newest first: every step of every feature
const log = await workflow.getWorkflowLog({ schema: 'my_schema', limit: 50, offset: 0 })
// [{ id: 311, schema: 'my_schema', table: 'roads', gid: 42, version_gid: 17, status: 1, status_name: 'drafted',
//    operation: 'insert', user: 'joe', author: 'joe', reviewer: null, publisher: null,
//    created: '2026-11-27 10:15:00+00', roles: { joe: 'author', ann: 'reviewer' } }]

// Send a feature on from a log entry
const entry = log[0]
await workflow.patchWorkflowItem(entry.schema, entry.table, entry.gid)
```

`getWorkflowLog` is not tied to one table: the database owner gets the whole log, a sub-user the entries of the tables they have a role on, and a sub-user without any role an empty array. All options are optional (`limit` 1-1000, default 100); no total count is returned, so page until fewer than `limit` entries come back. `roles` holds the roles on the table when the step was made. Items from `getWorkflowItem` carry `schema` and `table` too on a server that has the log.

Items are created by edits through the Feature API and WFS-T on a workflow table, and move through `drafted` (1) → `reviewed` (2) → `published` (3). An approval sets the status of the caller's role: author 1, reviewer 2, publisher and the database owner 3. Without `{ all: true }` a reviewer sees drafted items, a publisher and the owner see drafted and reviewed ones, and an author none. A sub-user without a role reads published features only.

Errors are thrown as `CentiaApiError`: `403 NO_WORKFLOW_ROLE` (no role on the table, also when reading items), `404 WORKFLOW_ITEM_NOT_FOUND`, `404 FEATURE_NOT_FOUND`, `404 TABLE_NOT_FOUND`, `409 WORKFLOW_STATUS_CONFLICT` (already at or past the caller's status), `409 VERSION_ENDED`, `409 WORKFLOW_NOT_ENABLED`, `400 INVALID_REQUEST` (a gid that is not digits, or an unknown role).

## Snapshots (GeoParquet exports)

`Snapshots` wraps the snapshot API: asynchronous GeoParquet exports of a table or view to S3, and read access to the published snapshot files. It takes a `CentiaHttpClient` and requires a Bearer token:

```ts
import { createCentiaClient, Snapshots } from '@mapcentia/gc2-sdk'

const snapshots = new Snapshots(http)

// Queue an export (202; super-user only). The export runs asynchronously.
// formats picks the output format(s) — 'parquet' (default) and/or 'flatgeobuf'.
const { id } = await snapshots.postSnapshot({
  schema: 'geodanmark', relation: 'bygning', srs: 25832, formats: ['parquet', 'flatgeobuf'],
})

// Or queue several at once (all-or-nothing; accepted jobs come back in request order).
// getSnapshot also accepts an array of ids.
const accepted = await snapshots.postSnapshot([
  { schema: 'geodanmark', relation: 'bygning' },
  { schema: 'geodanmark', relation: 'vej' },
])
const both = await snapshots.getSnapshot(accepted.map((a) => a.id))

// Poll until it finishes (succeeded/failed/superseded) — or use getSnapshot(id) yourself
const job = await snapshots.waitForSnapshot(id, { intervalMs: 2000, timeoutMs: 300_000 })
if (job.status === 'failed') throw new Error(job.error ?? 'export failed')

// List jobs, optionally filtered (super-user only)
const jobs = await snapshots.getSnapshots({ schema: 'geodanmark', relation: 'bygning' })

// Rewrite the whole STAC catalog of the database's snapshots (super-user
// only). A publish already updates its own relation's documents, so this is
// a repair tool — slow on a large catalog, and queued snapshots wait for it.
const rebuild = await snapshots.postSnapshotCatalogRebuild() // 202; 409 while one is active
const done = await snapshots.waitForSnapshotCatalogRebuild(rebuild.id, { timeoutMs: 1_800_000 })
if (done.status === 'failed') throw new Error(done.error ?? 'catalog rebuild failed') // failed_documents of documents
const rebuilds = await snapshots.getSnapshotCatalogRebuilds() // newest 50

// Read API — any user with read access to the relation:
const published = await snapshots.getRelationSnapshots('geodanmark', 'bygning') // newest first
const meta = await snapshots.getRelationSnapshot('geodanmark', 'bygning', '2026-09-16')

// 'latest' resolves to the newest published snapshot in every date-taking
// method and URL builder; the metadata still carries the real snapshot_date.
const newest = await snapshots.getRelationSnapshot('geodanmark', 'bygning', 'latest')
const latestUrl = snapshots.getRelationSnapshotDataUrl('geodanmark', 'bygning', 'latest')

// The Parquet file itself. dataUrl for DuckDB/GDAL/plain fetch; the data
// methods return the raw Response (stream or buffer it yourself) and follow
// the 302 redirect to presigned storage URLs.
const url = snapshots.getRelationSnapshotDataUrl('geodanmark', 'bygning', '2026-09-16')
const head = await snapshots.headRelationSnapshotData('geodanmark', 'bygning', '2026-09-16') // Content-Length/ETag
const part = await snapshots.getRelationSnapshotData('geodanmark', 'bygning', '2026-09-16', { range: [0, 1023] })
const file = await snapshots.getRelationSnapshotFile('geodanmark', 'bygning', '2026-09-16', 'metadata-<id>.json')

// One specific output format ('parquet' | 'flatgeobuf'). The snapshot's
// `formats` array says what was produced (status/size/media_type/href).
const fgbUrl = snapshots.getRelationSnapshotDataFormatUrl('geodanmark', 'bygning', '2026-09-16', 'flatgeobuf')
const fgb = await snapshots.getRelationSnapshotDataFormat('geodanmark', 'bygning', '2026-09-16', 'flatgeobuf', { range: [0, 1023] })
```

The job API is super-user only (403 `SUPER_USER_ONLY`); creating throws 404 (relation not found), 409 (a snapshot of the relation is already pending or running) or 501 (snapshot storage not configured). The read API needs read access to the relation — sub-users with a deny/limit geofence rule get 403 `GEOFENCE_RULES_APPLY`. A snapshot with several data files answers 409 `MULTI_FILE_SNAPSHOT` on `/data`; list `files` in the metadata and fetch them with `getRelationSnapshotFile`.

## Scheduler (recurring imports)

`Scheduler` wraps the scheduler API: cron-scheduled data-import jobs and their runs. Super-user only. It takes a `CentiaHttpClient` and requires a Bearer token:

```ts
import { createCentiaClient, Scheduler } from '@mapcentia/gc2-sdk'

const scheduler = new Scheduler(http)

// Create one or more jobs (201; arrays are all-or-nothing). The new ids are
// parsed from the Location header, in request order.
const { ids } = await scheduler.postSchedulerJob({
  name: 'import buildings',
  schema: 'geodanmark',
  url: 'https://example.com/data.zip',
  schedule: '0 3 * * *', // 5-field cron
  epsg: 25832,           // defaults: epsg 4326, type "AUTO", encoding "UTF8",
                         // delete_append false, download_schema true, active true, snapshot false
  snapshot: true,
  snapshot_formats: ['parquet', 'flatgeobuf'], // formats of the post-import snapshot;
})                                             // null/omitted = server default; PATCH null resets

// Read jobs — a single id returns one job, an array returns an array
const jobs = await scheduler.getSchedulerJobs()
const job = await scheduler.getSchedulerJob(ids[0])
const some = await scheduler.getSchedulerJob([5497, 5498])

// Update / delete (delete is all-or-nothing; 409 if a run is in progress)
await scheduler.patchSchedulerJob(ids[0], { active: false })
await scheduler.deleteSchedulerJob([5497, 5498])

// Runs. Starting is asynchronous (202) — poll getSchedulerRuns until it finishes.
await scheduler.postSchedulerRun({ job: ids[0], force: true }) // force ignores delete_append and overwrites
const runs = await scheduler.getSchedulerRuns({ job: ids[0], status: 'running' })
const run = await scheduler.getSchedulerRun(runs[0].uuid)

// Stop a running run: SIGINT, escalated to SIGKILL by the server after 30 s.
// The request itself can take up to ~30 s — do not use a short timeout.
const { signal } = await scheduler.deleteSchedulerRun(runs[0].uuid)
```

Errors throw `CentiaApiError` with status/code: 400 `INVALID_CRON_FIELD`/`INPUT_VALIDATION_ERROR`, 404 `JOB_NOT_FOUND`/`RUN_NOT_FOUND`, 409 `JOB_RUNNING`.

## Tile seeder

`Tileseeder` wraps `/api/v4/tileseeder/jobs`: queued jobs that pre-render a mapcache tileset. Sub-users may use it; queueing requires write/owner on the tileset's relation. A sub-user sees its own jobs, a super-user every job of the database.

```ts
import { createCentiaClient, Tileseeder } from '@mapcentia/gc2-sdk'

const tileseeder = new Tileseeder(http)

// Queue a job (202). Only tileset, grid, zoom_start, zoom_end, name,
// extent_layer and threads may be sent — other fields are rejected with 400.
const job = await tileseeder.postSeedJob({
  tileset: 'myschema.roads',
  grid: 'g20',          // must be a grid the tileset declares; GC2 generates g20 for every tileset
  zoom_start: 0,        // zoom levels must lie within the grid's range
  zoom_end: 12,
  threads: 2,
})

// Several at once (all validated before any is queued; an array returns an array)
const jobs = await tileseeder.postSeedJob([
  { tileset: 'myschema.roads', grid: 'g20', zoom_start: 0, zoom_end: 10 },
  { tileset: 'myschema.rivers', grid: 'g20', zoom_start: 0, zoom_end: 10 },
])

// Poll until status is succeeded, failed or cancelled. getSeedJob includes the log tail.
const current = await tileseeder.getSeedJob(job.uuid)
const running = await tileseeder.getSeedJobs({ status: 'running' }) // no log in the list

// Stop: null when cancelled outright or already finished (204),
// { success, message: 'Stopping', uuid } when a running job's worker must act (202)
const stopping = await tileseeder.deleteSeedJob(job.uuid)
```

String fields are limited to 255 characters, and `extent_layer` must be a registered layer the caller can read. An `UNKNOWN_GRID` error lists the grids the tileset does have, so show its message to the user.

Status runs `pending → running → succeeded | failed | cancelled`; `stale` marks a running job whose heartbeat stopped 10 minutes ago. After a 202 from `deleteSeedJob` the job is not stopped yet — poll `getSeedJob` until `status` is `cancelled`. Errors throw `CentiaApiError`: 400 `INVALID_REQUEST`, 403 `INSUFFICIENT_PRIVILEGES`, 404 `JOB_NOT_FOUND`, and on POST 404 `TILESET_NOT_FOUND` (tileset not in the mapcache config) or `NOT_FOUND` (no mapcache config for the database), 429 `TOO_MANY_PENDING`.

## Search

`Search` wraps the Search API: full-text search in a relation's OpenSearch index (`/api/v4/schemas/{schema}/tables/{table}/search`) and the per-database analysis settings (`/api/v4/search/settings`). Queries and responses are passed to and from OpenSearch `_search` unaltered. Searching is open to sub-users with read access to the relation; building and dropping indexes and the settings are for the database owner only.

```ts
import { createCentiaClient, Search } from '@mapcentia/gc2-sdk'
import type { SearchSource } from '@mapcentia/gc2-sdk'

const search = new Search(http)

// (Re)build the index from the table/view: drops any existing index, bulk indexes
// all rows and refreshes, so it is searchable immediately. Needs a primary key.
const built = await search.buildSearchIndex('my_schema', 'my_table')
// { index: 'mydb_my_schema_my_table', message: 'Indexed 42 documents', errors: false, errors_in: [] }
if (built.errors) console.warn(built.errors_in) // some documents failed

// URI search: q, size, from, sort, _source, default_operator, df (any _search URI parameter works).
// Attribute fields are addressed as properties.<column>.
const byUri = await search.search('my_schema', 'my_table', {
  q: 'properties.name:Findme',
  size: 20,
  sort: 'properties.name.keyword:asc',
})

// Query DSL body: query, size, from, sort, _source, aggs, highlight (any _search body works)
const byDsl = await search.searchPost<SearchSource<{ name: string }>>('my_schema', 'my_table', {
  query: { match: { 'properties.name': 'Findme' } },
  sort: [{ 'properties.name.keyword': 'asc' }],
  _source: ['properties.name'],
})
console.log(byDsl.hits.total.value)
for (const hit of byDsl.hits.hits) {
  // _source is the GeoJSON-like document: { properties, geometry }
  console.log(hit._id, hit._score, hit._source.properties.name)
}

// Without a token: the database is in the path. Never sends credentials.
const anonymous = await search.searchPostPublic('my_database', 'my_schema', 'my_table', {
  query: { match: { 'properties.name': 'Findme' } },
})
const byUriAnonymous = await search.searchPublic('my_database', 'my_schema', 'my_table', { q: 'properties.name:Findme' })

// A large relation: queue the build as a job and poll it. The existing index answers searches meanwhile.
const job = await search.postSearchJob({ schema: 'my_schema', table: 'my_table' }) // 202
const current = await search.getSearchJob(job.uuid)   // status: pending | running | succeeded | failed | cancelled
const running = await search.getSearchJobs({ status: 'running' })
await search.deleteSearchJob(job.uuid)                // null when cancelled outright, stopping info when it was running

// Per-column mapping overrides live in the relation's metadata and take effect on the next build.
// PATCH replaces the relation's whole elasticsearch block: send every column that has overrides.
// (client is the createCentiaAdminClient() instance)
await client.provisioning.metadata.patchMetaData({
  relations: { 'my_schema.my_table': { elasticsearch: {
    name: { elasticsearchtype: 'text', analyzer: 'auto_complete_analyzer', search_analyzer: 'auto_complete_search_analyzer' },
  } } },
})

// Per-database analysis block ({ analysis: { analyzer, tokenizer, filter, ... } }).
// PUT replaces the default block wholesale and echoes the stored one. It applies to
// indexes built after the call, so rebuild existing indexes to pick it up.
const settings = await search.getSearchSettings()
await search.putSearchSettings({
  analysis: {
    analyzer: { my_analyzer: { type: 'custom', tokenizer: 'standard', filter: ['lowercase', 'my_syn'] } },
    filter: { my_syn: { type: 'synonym', synonyms: ['vej, road'] } },
  },
})

// Drop the index; the table itself is not touched. Resolves to { index, dropped: true }
await search.dropSearchIndex('my_schema', 'my_table')
```

Errors throw `CentiaApiError` with status/code: 400 `SEARCH_ERROR` (invalid query), `INDEX_BUILD_ERROR` (no primary key, or OpenSearch rejected the index) or `INVALID_DATA` (settings without an `analysis` object), 403 `NOT_OWNER`, and when a sub-user searches 403 `INSUFFICIENT_PRIVILEGES` (no read access) or `GEOFENCE_RULES_APPLY` (a deny/limit rule applies), 404 `INDEX_NOT_FOUND` (unknown relation, or no index built yet) or `INDEX_DROP_ERROR`. The token-less `searchPublic` and `searchPostPublic` answer 403 `AUTHENTICATION_REQUIRED` (reading the relation needs credentials) or `GEOFENCE_RULES_APPLY` (a deny/limit rule for everyone applies), and 404 `DATABASE_NOT_FOUND`, `TABLE_NOT_FOUND` or `INDEX_NOT_FOUND`. Search index jobs are for the database owner (403 `SUPER_USER_ONLY`) and answer 400 `INVALID_REQUEST` or `INDEX_BUILD_ERROR`, 404 `TABLE_NOT_FOUND` or `JOB_NOT_FOUND`, and 409 `JOB_ACTIVE` when the relation already has a pending or running job; `buildSearchIndex` answers 409 `JOB_ACTIVE` in that case too.

## Views and materialized-view refreshes

`Views` wraps the views of a schema (`/api/v4/schemas/{schema}/views`) and refresh jobs for materialized views (`/api/v4/views/refreshes`). It takes a `CentiaHttpClient` and is for the database owner only (`403 SUPER_USER_ONLY`):

```ts
import { createCentiaClient, Views } from '@mapcentia/gc2-sdk'

const views = new Views(http)

const all = await views.getView('my_schema')              // array
const one = await views.getView('my_schema', 'big_roads') // one object
// { name: 'big_roads', definition: ' SELECT ...', materialized: false, populated: null, _links: { self, table } }

// Create one view, or several in one transaction (created in order)
await views.postView('my_schema', { name: 'big_roads', definition: 'select * from my_schema.roads where lanes > 2' })

// Replace the definition of a plain view; existing columns must be kept, new ones go at the end
await views.patchView('my_schema', 'big_roads', { definition: 'select *, 1 as extra from my_schema.roads where lanes > 2' })
```

A materialized view (`materialized: true`) is created without data and cannot be read until it has been refreshed. A refresh can take long, so it runs as a job:

```ts
await views.postView('my_schema', { name: 'road_stats', definition: 'select ...', materialized: true })

const job = await views.postViewRefresh({ schema: 'my_schema', view: 'road_stats' }) // 202
const current = await views.getViewRefresh(job.uuid)  // status: pending | running | succeeded | failed | cancelled
const running = await views.getViewRefreshes({ status: 'running' })
await views.deleteViewRefresh(job.uuid)               // null when cancelled outright, stopping info when it was running
```

Things to know:

- `populated` is `null` for a plain view and `false` for a materialized view until its first refresh has succeeded.
- `concurrently: true` refreshes without blocking readers. PostgreSQL requires a unique index on the view and that it already holds data, so the first refresh cannot be concurrent.
- A materialized view's definition cannot be replaced (`409 MATERIALIZED_VIEW_NOT_REPLACEABLE`): drop it with the Table API and create it again.
- Dropping and renaming a view, its columns and its privileges stay with the Table API (`_links.table`).
- A list argument always returns an array.
- A server without these routes answers `404`.

Errors are thrown as `CentiaApiError`: `404 VIEW_NOT_FOUND`, `400 INVALID_NAME`, `400 INVALID_DEFINITION` (with PostgreSQL's message), `400 INPUT_VALIDATION_ERROR`, `409 RELATION_EXISTS`; for refreshes `400 NOT_MATERIALIZED`, `400 INVALID_REQUEST`, `404 JOB_NOT_FOUND` and `409 JOB_ACTIVE` (the view already has a pending or running refresh).

## Error handling

- Network/HTTP errors: thrown as `Error` with the status/body text when available.
- `HostNotSetError`: a client created without arguments was used before a sign-in stored the host. No request is sent; sign in first or pass a client from `createCentiaClient()`.
- Auth errors: the SDK auto‑refreshes access tokens when possible. If the refresh token is expired or missing, you’ll get an error and should re‑authenticate.


## Environment details

- Storage: tokens/options stored in `localStorage` when available; otherwise a global in‑memory store is used (`globalThis.__gc2_memory_storage`).
- Fetch: Node.js 18+ recommended (includes native `fetch`). For older Node versions, add a Fetch polyfill.

## License

The SDK is licensed under [The MIT License](https://opensource.org/license/mit)


---

## Advanced SqlBuilder examples (developer guide)

Below are practical, copy/paste‑ready snippets that demonstrate the SqlBuilder API in real scenarios. These mirror and condense the exhaustive examples in examples/test_builder.ts.

Setup (minimal schema with a foreign key for joins):
```ts
import { createSqlBuilder } from "@mapcentia/gc2-sdk";
import type { DBSchema } from "@mapcentia/gc2-sdk";

const schema = {
  name: "public",
  tables: [
    {
      name: "items",
      columns: [
        { name: "id", _typname: "int4", _is_array: false, is_nullable: false },
        { name: "name", _typname: "varchar", _is_array: false, is_nullable: false },
        { name: "type", _typname: "int4", _is_array: false, is_nullable: false },
      ],
      constraints: [
        { name: "items-pk", constraint: "primary", columns: ["id"] },
        {
          name: "items-type-fk",
          constraint: "foreign",
          columns: ["type"],
          referenced_table: "item_types",
          referenced_columns: ["id"],
        },
      ],
    },
    {
      name: "item_types",
      columns: [
        { name: "id", _typname: "int4", _is_array: false, is_nullable: false },
        { name: "type", _typname: "varchar", _is_array: false, is_nullable: true },
      ],
      constraints: [{ name: "item_types-pk", constraint: "primary", columns: ["id"] }],
    },
  ],
} as const satisfies DBSchema;

const b = createSqlBuilder(schema);
```

- Selecting all or specific columns
```ts
b.table("items").select().toSql();
// select "items".* from "public"."items"

b.table("items").select(["id", "name"]).toSql();
// select "items"."id", "items"."name" from "public"."items"
```

- AND filters (equality and arrays -> ANY)
```ts
b.table("items").select()
  .andWhere({ id: 3, type: [1,2,3] })
  .toSql();
// where "items"."id" = :items_id_1 and "items"."type" = ANY(:items_type_2)
```

- OR filters (object groups)
```ts
b.table("items").select()
  .orWhere({ id: 1 })
  .orWhere({ id: 2 })
  .toSql();
// where ("items"."id" = :items_id_1) or ("items"."id" = :items_id_2)
```

- Operator predicates: comparisons, LIKE variants, IN/NOT IN, NULL checks
```ts
b.table("items").select()
  .andWhereOp("id", ">", 10)
  .andWhereOp("name", "ilike", "%foo%")
  .andWhereOp("type", "in", [1,2])
  .andWhereOp("name", "isnull")
  .toSql();
```

- Grouped predicates and OR chains
```ts
b.table("items").select()
  .andWhereOpGroup([
    ["type", "in", [1,2]],
    ["id", ">=", 10],
  ])
  .orWhereOpGroup([["name", "ilike", "%foo%"]])
  .orWhereOpGroup([["name", "ilike", "%bar%"], ["id", "<", 50]])
  .toSql();
```

- JOIN by foreign key + selecting from the joined table
```ts
// Auto-detects ON using FK items.type -> item_types.id
b.table("items").select(["id","name"]).join("item_types").toSql();
// select ... from "public"."items" inner join "public"."item_types" on "items"."type" = "item_types"."id"

// Select specific columns from joined table
b.table("items")
  .select(["id"])                // base table columns
  .join("item_types", "left")    // join type: inner|left|right|full
  .selectFrom("item_types", ["type"]) // joined table columns
  .toSql();

// Select all columns from the joined table
b.table("items").select(["id"]).join("item_types").selectFrom("item_types").toSql();
```

- ORDER BY, LIMIT, OFFSET
```ts
b.table("items").select().orderBy("id").toSql();
// order by "items"."id" asc

b.table("items").select().orderBy([["type","desc"],["id","asc"]]).toSql();

b.table("items").select().limit(25).offset(50).toSql();
```

- INSERT, UPDATE, DELETE
```ts
b.table("items").insert({ id: 1, name: "A", type: 1 }).returning(["id"]).toSql();

b.table("items").update({ name: "B" }).where({ id: 1 }).returning(["id","name"]).toSql();

b.table("items").delete().where({ id: 1 }).toSql();
```

- Special value types (ranges, intervals, geometry) – supported at compile‑time and runtime
```ts
// Ranges (e.g., tstzrange)
const events = {
  name: "public",
  tables: [{
    name: "events",
    columns: [
      { name: "id", _typname: "int4", _is_array: false, is_nullable: false },
      { name: "period", _typname: "tstzrange", _is_array: false, is_nullable: true },
    ]
  }]
} as const satisfies DBSchema;

createSqlBuilder(events).table("events").select().andWhere({
  period: {
    lower: "2024-01-01T00:00:00+00:00",
    upper: "2024-12-31T23:59:59+00:00",
    lowerInclusive: true,
    upperInclusive: false,
  }
}).toSql();

// Interval
const durations = {
  name: "public",
  tables: [{
    name: "durations",
    columns: [
      { name: "id", _typname: "int4", _is_array: false, is_nullable: false },
      { name: "duration", _typname: "interval", _is_array: false, is_nullable: true },
    ]
  }]
} as const satisfies DBSchema;

createSqlBuilder(durations).table("durations").select().andWhere({
  duration: { y: 0, m: 1, d: 0, h: 2, i: 0, s: 0 }
}).toSql();

// Geometry (point example)
const shapes = {
  name: "public",
  tables: [{
    name: "shapes",
    columns: [
      { name: "id", _typname: "int4", _is_array: false, is_nullable: false },
      { name: "pt", _typname: "point", _is_array: false, is_nullable: true },
    ]
  }]
} as const satisfies DBSchema;

createSqlBuilder(shapes).table("shapes").select().andWhere({ pt: { x: 1, y: 2 } }).toSql();
```

Notes and tips:
- All SQL is schema‑qualified: from "schema"."table" and in JOINs.
- Type hints are added automatically for all parameters (scalars and arrays). Arrays are hinted as e.g. int4[], scalars as their base type (e.g., int4, varchar, jsonb).
- Runtime validation mirrors the editor’s type checks: invalid column names, wrong orderBy direction, bad join type, negative limit/offset, wrong where/whereOp value shapes (including range/interval/geometry), and nulls on non‑nullable columns produce clear errors.
- For more, see the full script in examples/test_builder.ts which prints the generated SQL and parameters for dozens of cases.
