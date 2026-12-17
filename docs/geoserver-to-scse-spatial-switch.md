# Direct Switch: GeoServer → `scse-spatial`

**Date:** 2026-12-15  
**Approach:** Direct replacement in one PR — **no** `MAP_BACKEND` feature flag, **no** dual backend, **no** `provide-api` fallback.  
**Decision (GeoTIFF-only downloads):** Rodrigo (23:11 Madrid, Dec 15) chose Option A — accept GeoTIFF-only downloads with `scse-spatial`; `?format=netcdf` on `/api/impact-geo` returns HTTP `400` (`Unsupported format: netcdf. Only GeoTIFF is supported (use format=geotiff).`).  
**Rollout & rollback order** (required because `.github/workflows/deploy.yml` auto-deploys `iiasa-production` on push to `main`, while env manifests live outside this repo):
1. **Before merging to `main`:** IIASA ops adds `SCSE_SPATIAL_*` to the external production manifest while **keeping `GEOSERVER_*` in place** (the running GeoServer image ignores `SCSE_SPATIAL_*`).
2. **Merge PR to `main`:** Auto-deploy rolls out the new image reading `SCSE_SPATIAL_*`; run the live smoke check immediately.
3. **Instant rollback if needed:** `git revert` or redeploy the previous API/web container images works immediately with **zero manifest edits** because `GEOSERVER_*` is still configured. Remove `GEOSERVER_*` from external manifests (and delete `geoserver/` in a tiny cleanup PR) only after burn-in is clean.

---

## 1. Code Changes

### Backend (`api/`, `server.ts`)
- **`api/views/impact-geo.ts`** — Replace the GeoServer WCS 2.0.1 client directly with the `scse-spatial` two-hop client (stay standard Node 26 + Bun compatible so Vitest and Bun tests both run cleanly):
  - **Config (`scseSpatialConfig(env)`):** Read `SCSE_SPATIAL_URL`, `SCSE_SPATIAL_PLATFORM`, `SCSE_SPATIAL_HIERARCHY_ID` (positive integer), plus confirmed auth config (only if IIASA requires auth). Missing/invalid config throws `ImpactGeoConfigurationError` (`503`).
  - **Hop 1 (lookup):** `PATCH {url}/v1/{platform}/rasters?limit=2` with `{ hierarchy_id, parameters: { indicator, scenario, geography, reference_period, temporal, spatial, percentile: "50th-percentile", year } }` (`year` as integer; strings normalized via `coverageIdSegment()`).
    - `results.length === 0` or `geotiff_path == null` → `ImpactGeoCoverageNotFoundError` (`404`).
    - `total > 1` (or `results.length > 1`) → log a `console.warn` with `total` and returned raster IDs so duplicate ingests or under-constrained queries surface instead of failing silently, then proceed with `results[0]`.
    - Non-2xx (e.g. `404 PlatformNotFound`, `401/403`, `422`, `5xx`) → `ImpactGeoUpstreamError` (`502`, with `operation: 'LookupRaster'`).
  - **Hop 2 (GeoTIFF stream):** `GET {url}/data/{geotiff_path}` within the same 30s header deadline (clearing the timer once valid `200` `image/tiff` / `application/octet-stream` headers arrive so large downloads keep streaming; keeping `callerSignal` attached for client disconnect).
    - Hop 2 `404` → `ImpactGeoUpstreamError` (`502`, `code: 'MAP_ASSET_NOT_FOUND'`, `operation: 'FetchGeoTiff'`), not expected `404`, so broken `/data/` paths or dangling S3 objects fail loudly.
  - Drop `netcdf` / `application/x-netcdf` and collapse `fetchImpactGeoRaster` + `fetchImpactGeoDownload` into one GeoTIFF fetch.
- **`api/routes/impact-geo.ts`** — Explorer maps & downloads:
  - Switch `geoServerConfig(c)` to `scseSpatialConfig(c.env)`.
  - In `invalidOptionalParams` (`L36`), accept only `format === 'geotiff'` (`?format=netcdf` → `400 Unsupported format: netcdf. Only GeoTIFF is supported (use format=geotiff).`; GeoTIFF-only downloads approved by Rodrigo, 23:11 Madrid, Dec 15, Option A).
  - Remove the `.nc` download branch (`L118–132`); always serve `.tif` (`image/tiff`, `cache-control: no-store`). Set `cache-control: no-store` on grid responses (`L133–136`) as well.
  - Explicitly rename `GEOSERVER_*` error codes → `MAP_*` (`MAP_TIMEOUT` → `504`, `MAP_NETWORK_ERROR`, `MAP_HTTP_ERROR`, `MAP_ASSET_NOT_FOUND`, `MAP_INVALID_RESPONSE`, `MAP_CONFIGURATION_ERROR` → `503`, `MAP_UPSTREAM_ERROR`) and `geoserver_request_failed` → `map_request_failed` (logging `operation: 'LookupRaster' | 'FetchGeoTiff'`, `spatialHost`, `platform`, `hierarchyId`, never secrets).
- **`api/routes/scoreboard.ts`** — EU Scoreboard raster maps:
  - Delete the duplicated `geoServerConfig(c)` (`L52–60`) and call the shared `scseSpatialConfig(c.env)` + `fetchImpactGeoRaster(...)` (`L111–131`), keeping `499` abort handling, `503` on missing config, and `ImpactGeoCoverageNotFoundError` → `emptyRasterMapResult`.
  - In the raster `catch` block, return HTTP `504` when `reason instanceof ImpactGeoUpstreamError && reason.code === 'MAP_TIMEOUT'` (else `502`) and log `{ code, operation, upstreamStatus }` alongside `{ path, sector, reasonName }`.
  - Set `cache-control: no-store` on raster and empty responses.
- **`api/scoreboard/rasters.ts`** — Generalize `'GeoServer returned ...'` error messages (`L20, L22`), and normalize Float32 `GDAL_NODATA` (`raster instanceof Float32Array ? Math.fround(noData) : noData`) so fill values like `1e20` match cleanly.
- **`api/types.ts`, `server.ts`, `.env.example`, `docker-compose.yml`** — Replace `GEOSERVER_*` with `SCSE_SPATIAL_*`. In `server.ts`, emit a 1-line sanitized boot log (`Maps: scse-spatial (host, platform, hierarchyId)` or `Maps: disabled`, never secrets). Leave `geoserver/` untouched in this cutover PR and delete it in a tiny post-burn-in cleanup PR once `GEOSERVER_*` is removed from external manifests.

### Frontend (`src/`)
- **`src/lib/maps/impact-geo-grid.js`** — Change `formats: ['netcdf', 'geotiff']` → `formats: ['geotiff']` (`L52`), generalize `'GeoServer returned ...'` error messages (`L31, L35`), and harden `isNoData` (`L3–5`) to check `!Number.isFinite(value)` and match `values instanceof Float32Array ? Math.fround(noData) : noData`.
  - With `formats: ['geotiff']`, `DataDownloadMenu.svelte` automatically renders a direct `"Download data"` link (`format=geotiff&resolution=native`) for 1 scenario and keeps the scenario-picker popover for 2–3 scenarios.
- **No-empty-cache fix** (see §3 below): `src/routes/(default)/impacts/eu-scoreboard/components/resource.js` and `src/routes/app/scoreboard/map/+server.js`.

### Tests & Docs
- Update `api/views/impact-geo.test.ts` (2-hop `scse-spatial` mocks, `total > 1` warning, Float32/safety tests, disconnect test at `L222–232` converted from `'netcdf'` to `'geotiff'`).
- Update `api/routes/impact-geo.test.ts` (`?format=netcdf` → `400`, `MAP_*` / `map_request_failed`, GeoTIFF download + grid tests), `api/routes/scoreboard.test.ts` (including `MAP_TIMEOUT` → `504` and logged `code`/`operation`), `api/scoreboard/rasters.test.ts` / `src/lib/maps/impact-geo-grid.test.js` (`formats: ['geotiff']` + Float32 `GDAL_NODATA`), `src/routes/(default)/impacts/explore/components/ImpactGeo/ImpactGeo.test.js` (`L176–194`), `src/routes/(default)/impacts/eu-scoreboard/components/resource.test.js`, and `src/routes/app/scoreboard/routes.test.js`.
- Update `docs/geoserver-setup.md` with the new `SCSE_SPATIAL_*` env vars, `MAP_*` codes, and GeoTIFF-only contract, and update stale `GEOSERVER_URL` / GeoServer layer references in `docs/eu-scoreboard-topics.md` (`L46, 243–248, 283`), `docs/eu-scoreboard-runtime-loading.md` (`L39–41`), and `docs/chart-config.md` (`L105`).

---

## 2. Environment Variables (`SCSE_SPATIAL_*` Replacing `GEOSERVER_*`)

| Remove (post-burn-in) | Add (before merge) | Notes |
| --- | --- | --- |
| `GEOSERVER_URL` | `SCSE_SPATIAL_URL` | Base URL (`https:` or internal cluster `http:`, e.g. `https://spatial.ece.iiasa.ac.at` or `http://scse-spatial:8000`) |
| `GEOSERVER_WORKSPACE` | `SCSE_SPATIAL_PLATFORM` | Platform slug, e.g. `provide` or `sparccle` |
| `GEOSERVER_USERNAME` | `SCSE_SPATIAL_HIERARCHY_ID` | Positive integer hierarchy ID (e.g. `3` for `explorer`) |
| `GEOSERVER_PASSWORD` | *(auth var only if IIASA requires it)* | Anonymous = none; Manager JWT = reuse `IXMP4_USERNAME`/`IXMP4_PASSWORD` via `api/platform.ts`; static token = `SCSE_SPATIAL_TOKEN` |

Scoreboard rasters are on the same platform in a separate hierarchy (`scoreboard`, ID `2`, keyed by `scenario`, `country`, `indicator` and `year`), so ops also adds `SCSE_SPATIAL_SCOREBOARD_HIERARCHY_ID=2`.

---

## 3. Essential Safety Items

1. **Lock down the Hop 2 GeoTIFF fetch:**
   - Validate `SCSE_SPATIAL_URL`: allow `https:` and `http:` (so IIASA internal Kubernetes/Docker service URLs like `http://scse-spatial:8000` work without hitting Cloudflare WAF), while rejecting non-HTTP schemes (`file:`, `data:`, etc.) and embedded `username`/`password` (`503`).
   - Treat `geotiff_path` strictly as a relative path under `/data/`: reject URI schemes (`http:`, `file:`, etc.), `//`, `\`, control/query/fragment characters, and `.`/`..` segments; resolve against `{SCSE_SPATIAL_URL}/data/` and assert `resolved.origin === baseUrl.origin && resolved.pathname.startsWith(dataRoot.pathname)`. Do **not** speculatively strip a leading `data/` segment unless confirmed by IIASA's live sample in §4 item 3.
   - Fetch with `redirect: 'manual'` (reject redirects rather than following cross-origin).
   - Never send auth tokens cross-origin, over plain `http:` to public hosts, or to public `/data/*`, and redact tokens from all logs and error responses.
2. **Do not cache empty Scoreboard maps for 24 hours:**
   - Today `src/routes/(default)/impacts/eu-scoreboard/components/resource.js:24` sets `persist = true` and `cacheWhen = (data) => data.status !== 'error'`, which persists HTTP `200 { status: 'empty' }` in IndexedDB for 24h (1h without revalidation).
   - Narrow `cacheWhen` for `resource === 'map'` to `(data) => data.status === 'ready'`, and set `{ headers: { 'cache-control': 'no-store' } }` directly in `src/routes/app/scoreboard/map/+server.js` whenever `scoreboard.indicator?.type === 'raster' || result.status === 'empty'`. Newly loaded IIASA rasters (or a rollback) then appear immediately on reload.

---

## 4. What IIASA Must Provide

1. **Platform & dataset IDs:** `SCSE_SPATIAL_URL` (preferring an internal cluster address if available), `SCSE_SPATIAL_PLATFORM`, and numeric `SCSE_SPATIAL_HIERARCHY_ID` for PROVIDE Explorer — plus whether EU Scoreboard rasters share that same platform/hierarchy or use `/v1/sparccle` (`scoreboard` ID `2` vs `explorer` ID `3`).
2. **Auth & ops alerts:** Confirm whether `PATCH /v1/{platform}/rasters` and `GET /data/*` are anonymous, Scenario Services Manager JWT (`api.manager.ece.iiasa.ac.at/v1`), or static Bearer token (providing credentials if needed), and confirm no external alert matches the old `geoserver_request_failed` / `GEOSERVER_*` names.
3. **Pre-deploy live sample check & manifest sequencing:**
   - Provide one live `RasterLayerResponse` + GeoTIFF from the newly loaded dataset (plus 1 Scoreboard sample if Scoreboard uses a separate hierarchy) to verify before merging:
     - Exact `geotiff_path` format (confirm whether paths are already relative to `/data/`).
     - Geometry & values (since static S3 GeoTIFFs no longer pass through WCS `outputCrs=EPSG:4326`): `EPSG:4326`, longitudes in `[-180, 180]`, north-up orientation, `GTRasterTypeGeoKey = 1` / visual alignment against `geo-shape`, square cells, clean Float32/Float64 NoData decoding, `meta.unit` matching `ixmp4` display units, and 2-scenario `calculateDifference`.
     - Contract edges: slugification (`°C`, decimals, diacritics), `422` vs empty `200` on out-of-enum facet values, and a 3-scenario parallel Explorer load against Cloudflare WAF (if using a public URL).
   - Ops adds `SCSE_SPATIAL_*` to the external production manifest **before** merging to `main`, keeping `GEOSERVER_*` intact until burn-in succeeds.

---

## 5. Estimate

| Task | Estimate |
| --- | --- |
| `scse-spatial` 2-hop client (`?limit=2`, Hop 2 security guards) + unit tests (`api/views/impact-geo.ts`) | **0.5 – 0.75 d** *(+0.25–0.5 d if Manager JWT or separate 4-param Scoreboard query is needed)* |
| Route wiring (`impact-geo.ts`, `scoreboard.ts` `504`/logs, `server.ts` boot log), env vars, GeoTIFF-only + Float32 NoData hardening, Scoreboard IndexedDB empty-cache fix | **0.25 – 0.5 d** |
| Route/frontend test updates, docs (`geoserver-setup.md` + Scoreboard/chart docs), and live smoke check against IIASA's loaded data (Explorer 3-scenario + difference, GeoTIFF download, Scoreboard raster) | **0.25 – 0.5 d** |
| **Total** | **1.0 – 1.75 dev-days** *(midpoint ~1.25–1.5 d)* |
