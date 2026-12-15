# Direct Switch: GeoServer → `scse-spatial`

**Date:** 2026-12-15  
**Approach:** Direct replacement in one PR — **no** `MAP_BACKEND` feature flag, **no** dual backend, **no** `provide-api` fallback.  
**Rollback:** `git revert` or redeploy the previous API/web container images (restoring `GEOSERVER_*` env vars in the external deployment manifest).

---

## 1. Code Changes

### Backend (`api/`, `server.ts`)
- **`api/views/impact-geo.ts`** — Replace the GeoServer WCS 2.0.1 client directly with the `scse-spatial` two-hop client (stay standard Node 26 + Bun compatible so Vitest and Bun tests both run cleanly):
  - **Config (`scseSpatialConfig(env)`):** Read `SCSE_SPATIAL_URL`, `SCSE_SPATIAL_PLATFORM`, `SCSE_SPATIAL_HIERARCHY_ID` (positive integer), plus confirmed auth config (only if IIASA requires auth). Missing/invalid config throws `ImpactGeoConfigurationError` (`503`).
  - **Hop 1 (lookup):** `PATCH {url}/v1/{platform}/rasters?limit=1` with `{ hierarchy_id, parameters: { indicator, scenario, geography, reference_period, temporal, spatial, percentile: "50th-percentile", year } }` (`year` as integer; strings normalized via `coverageIdSegment()`).
    - `results.length === 0` or `geotiff_path == null` → `ImpactGeoCoverageNotFoundError` (`404`).
    - Non-2xx (e.g. `404 PlatformNotFound`, `401/403`, `422`, `5xx`) → `ImpactGeoUpstreamError` (`502`).
  - **Hop 2 (GeoTIFF stream):** `GET {url}/data/{geotiff_path}` within the same 30s header deadline (clearing the timer once valid `200` `image/tiff` / `application/octet-stream` headers arrive so large downloads keep streaming; keeping `callerSignal` attached for client disconnect).
    - Hop 2 `404` → `ImpactGeoUpstreamError` (`502`), not expected `404`, so broken `/data/` paths or dangling S3 objects fail loudly.
  - Drop `netcdf` / `application/x-netcdf` and collapse `fetchImpactGeoRaster` + `fetchImpactGeoDownload` into one GeoTIFF fetch.
- **`api/routes/impact-geo.ts`** — Explorer maps & downloads:
  - Switch `geoServerConfig(c)` to `scseSpatialConfig(c.env)`.
  - In `invalidOptionalParams` (`L37`), accept only `format === 'geotiff'` (`?format=netcdf` → `400 Unsupported format: netcdf`).
  - Remove the `.nc` download branch (`L118–132`); always serve `.tif` (`image/tiff`, `cache-control: no-store`). Set `cache-control: no-store` on grid responses (`L133–136`) as well.
  - Update error log fields to log the `scse-spatial` host/platform without secrets.
- **`api/routes/scoreboard.ts`** — EU Scoreboard raster maps:
  - Delete the duplicated `geoServerConfig(c)` (`L52–60`) and call the shared `scseSpatialConfig(c.env)` + `fetchImpactGeoRaster(...)` (`L111–131`), keeping `499` abort handling, `503` on missing config, and `ImpactGeoCoverageNotFoundError` → `emptyRasterMapResult`.
  - Set `cache-control: no-store` on raster and empty responses.
- **`api/scoreboard/rasters.ts`** — Generalize `'GeoServer returned ...'` error messages (`L20, L22`).
- **`api/types.ts`, `server.ts`, `.env.example`, `docker-compose.yml`** — Replace `GEOSERVER_*` with `SCSE_SPATIAL_*` (and delete `geoserver/` once cut over, or in the same PR).

### Frontend (`src/`)
- **`src/lib/maps/impact-geo-grid.js`** — Change `formats: ['netcdf', 'geotiff']` → `formats: ['geotiff']` (`L52`) and generalize `'GeoServer returned ...'` error messages (`L31, L35`).
  - With `formats: ['geotiff']`, `DataDownloadMenu.svelte` automatically renders a direct `"Download data"` link (`format=geotiff&resolution=native`) for 1 scenario and keeps the scenario-picker popover for 2–3 scenarios.
- **No-empty-cache fix** (see §3 below): `src/routes/(default)/impacts/eu-scoreboard/components/resource.js` and `src/routes/app/scoreboard/map/+server.js`.

### Tests & Docs
- Update `api/views/impact-geo.test.ts` (replace WCS mocks with `scse-spatial` 2-hop + safety tests; convert the disconnect test at `L222–232` from `'netcdf'` to `'geotiff'`).
- Update `api/routes/impact-geo.test.ts` (`?format=netcdf` → `400`, GeoTIFF download + grid tests), `api/routes/scoreboard.test.ts`, `src/lib/maps/impact-geo-grid.test.js` (`formats: ['geotiff']`), and `src/routes/(default)/impacts/explore/components/ImpactGeo/ImpactGeo.test.js` (`L176–194`).
- Update `docs/geoserver-setup.md` (or replace with `docs/scse-spatial-setup.md`) with the new env vars and GeoTIFF-only contract.

---

## 2. Environment Variables (`SCSE_SPATIAL_*` Replacing `GEOSERVER_*`)

| Remove | Add | Notes |
| --- | --- | --- |
| `GEOSERVER_URL` | `SCSE_SPATIAL_URL` | Base URL, e.g. `https://spatial.ece.iiasa.ac.at` |
| `GEOSERVER_WORKSPACE` | `SCSE_SPATIAL_PLATFORM` | Platform slug, e.g. `provide` or `sparccle` |
| `GEOSERVER_USERNAME` | `SCSE_SPATIAL_HIERARCHY_ID` | Positive integer hierarchy ID (e.g. `3` for `explorer`) |
| `GEOSERVER_PASSWORD` | *(auth var only if IIASA requires it)* | Anonymous = none; Manager JWT = reuse `IXMP4_USERNAME`/`IXMP4_PASSWORD` via `api/platform.ts`; static token = `SCSE_SPATIAL_TOKEN` |

*(Only add `SCSE_SPATIAL_SCOREBOARD_PLATFORM` / `SCSE_SPATIAL_SCOREBOARD_HIERARCHY_ID` if IIASA puts Scoreboard rasters on a different platform/hierarchy than Explorer.)*

---

## 3. Essential Safety Items

1. **Lock down the Hop 2 GeoTIFF fetch:**
   - Validate `SCSE_SPATIAL_URL`: require `https:` (allow `http:` only for local dev) and reject embedded `username`/`password` (`503`).
   - Treat `geotiff_path` strictly as a relative path under `/data/`: reject URI schemes (`http:`, `file:`, etc.), `//`, `\`, and `..` segments; resolve against `SCSE_SPATIAL_URL` and assert `resolved.origin === baseUrl.origin && resolved.pathname.startsWith('/data/')`.
   - Fetch with `redirect: 'manual'` (reject redirects rather than following cross-origin).
   - Never send auth tokens cross-origin or to public `/data/*`, and redact tokens from all logs and error responses.
2. **Do not cache empty Scoreboard maps for 24 hours:**
   - Today `src/routes/(default)/impacts/eu-scoreboard/components/resource.js:24` sets `persist = true` and `cacheWhen = (data) => data.status !== 'error'`, which persists HTTP `200 { status: 'empty' }` in IndexedDB for 24h (1h without revalidation).
   - Narrow `cacheWhen` for `resource === 'map'` to `(data) => data.status === 'ready'`, and set `{ headers: { 'cache-control': 'no-store' } }` directly in `src/routes/app/scoreboard/map/+server.js` whenever `scoreboard.indicator?.type === 'raster' || result.status === 'empty'`. Newly loaded IIASA rasters (or a rollback) then appear immediately on reload.

---

## 4. What IIASA Must Provide

1. **Platform & dataset IDs:** `SCSE_SPATIAL_URL`, `SCSE_SPATIAL_PLATFORM`, and numeric `SCSE_SPATIAL_HIERARCHY_ID` for PROVIDE Explorer — plus whether EU Scoreboard rasters share that same platform/hierarchy or use `/v1/sparccle` (`scoreboard` ID `2` vs `explorer` ID `3`).
2. **Auth:** Confirm whether `PATCH /v1/{platform}/rasters` and `GET /data/*` are anonymous, Scenario Services Manager JWT (`api.manager.ece.iiasa.ac.at/v1`), or static Bearer token (and provide credentials if needed).
3. **One live sample + manifest update:** One real `RasterLayerResponse` + GeoTIFF from the newly loaded dataset to verify `geotiff_path` format and EPSG:4326/square-cell decoding before deploying, plus ops updating the external production deployment manifest with `SCSE_SPATIAL_*`.

---

## 5. Estimate

| Task | Estimate |
| --- | --- |
| `scse-spatial` 2-hop client + Hop 2 security guards + unit tests (`api/views/impact-geo.ts`) | **0.5 – 0.75 d** *(+0.25–0.5 d if Manager JWT or separate 4-param Scoreboard query is needed)* |
| Route wiring (`impact-geo.ts`, `scoreboard.ts`), env vars, GeoTIFF-only API + frontend, Scoreboard IndexedDB empty-cache fix | **0.25 – 0.5 d** |
| Route/frontend test updates, docs, and live smoke check against IIASA's loaded data (Explorer single + difference, GeoTIFF download, Scoreboard raster) | **0.25 – 0.5 d** |
| **Total** | **1.0 – 1.75 dev-days** *(midpoint ~1.25–1.5 d)* |
