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
  - Both datasets use anonymous requests on `sparccle`. Each route checks its own hierarchy ID and returns `503` for missing or invalid settings.
  - **Lookup** — `PATCH {url}/v1/sparccle/rasters?limit=2` with `{ hierarchy_id, parameters }`. Use an integer `year` and normalize strings with `coverageIdSegment()`.
    - Explorer uses hierarchy `3` with `indicator`, `scenario`, `geography`, `reference_period`, `temporal`, `spatial`, `percentile` (`50th-percentile`) and `year`.
    - Scoreboard uses hierarchy `2` with only `scenario`, `country`, `indicator` and `year`.
    - An empty result or missing `geotiff_path` gives Explorer a `404` and Scoreboard a `200` with `status: 'empty'`.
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
- **`api/routes/scoreboard.ts`** — EU Scoreboard raster maps
  - Use `scoreboardSpatialConfig(c.env)` and `fetchScoreboardRaster(...)`. A scenario's `rasterName` takes precedence over its ixmp4 ID. Use the country name for `country`.
  - Return an empty `499` on disconnect. The Scoreboard route returns only `error` for a map timeout (`504`) or other upstream failure (`502`) and logs the details. The Explorer route also returns `code` and `requestId`.
  - Set `cache-control: no-store` on raster and empty responses.
- **`api/server-options.ts`** — If either route takes more than 45 seconds to respond, the server returns HTTP `504` with `error`, `code: "REQUEST_TIMEOUT"`, `requestId` and `timeoutMs: 45000`. The same ID appears in `X-Request-ID`.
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

Keep the existing `GEOSERVER_*` settings for rollback. Add these four settings before the switch.

| Setting | Use |
| --- | --- |
| `SCSE_SPATIAL_URL=https://spatial.ece.iiasa.ac.at` | Public base URL. An internal service URL such as `http://scse-spatial:8000` also works. |
| `SCSE_SPATIAL_PLATFORM=sparccle` | Shared by both datasets |
| `SCSE_SPATIAL_HIERARCHY_ID=3` | Explorer maps, embeds and downloads |
| `SCSE_SPATIAL_SCOREBOARD_HIERARCHY_ID=2` | EU Scoreboard maps and embeds |

---

## 3. Essential Safety Items

1. **Lock down the Hop 2 GeoTIFF fetch:**
   - Validate `SCSE_SPATIAL_URL`: allow `https:` and `http:` (so IIASA internal Kubernetes/Docker service URLs like `http://scse-spatial:8000` work without hitting Cloudflare WAF), while rejecting non-HTTP schemes (`file:`, `data:`, etc.) and embedded `username`/`password` (`503`).
   - Keep both requests on the configured origin, even when the base path starts with `//`. Resolve `geotiff_path` under `{SCSE_SPATIAL_URL}/data/` and keep every segment, including a leading `data/`. Reject absolute paths, schemes, empty segments, backslashes, control characters, queries, fragments and `.` or `..` segments.
   - Fetch with `redirect: 'manual'` (reject redirects rather than following cross-origin).
2. **Keep empty Scoreboard maps out of the cache.** The browser saves only maps with `status: 'ready'`. The app sends `Cache-Control: no-store` for rasters and for any map that is not ready.

---

## 4. What IIASA Must Provide

1. Use the four settings in §2. Both the raster lookup and GeoTIFF download allow anonymous access.
2. Check external alerts for references to `geoserver_request_failed` and `GEOSERVER_*`.
3. Check one lookup and GeoTIFF from each hierarchy before rollout.
   - Check that each `geotiff_path` is relative to `/data/`.
   - Verify `EPSG:4326`, longitudes in `[-180, 180]`, north-up alignment, `GTRasterTypeGeoKey = 1`, square cells and Float32/Float64 NoData handling. Compare the grid with `geo-shape` and confirm the display unit. Scoreboard takes its unit from the topic.
   - Check names containing `°C`, decimals and accents. Distinguish invalid requests (`422`) from an empty lookup (`200`). In Explorer, check a two-scenario difference and three simultaneous maps.
4. Ops adds `SCSE_SPATIAL_*` to the external production manifest before merging to `main` and keeps `GEOSERVER_*` available for rollback.

---

## 5. Estimate

| Task | Estimate |
| --- | --- |
| `scse-spatial` client for both hierarchies, path checks and unit tests (`api/views/impact-geo.ts`) | **0.5 – 0.75 d** |
| Route wiring (`impact-geo.ts`, `scoreboard.ts` `504`/logs, `server.ts` boot log), env vars, GeoTIFF-only + Float32 NoData hardening, Scoreboard IndexedDB empty-cache fix | **0.25 – 0.5 d** |
| Route/frontend test updates, docs (`geoserver-setup.md` + Scoreboard/chart docs), and live smoke check against IIASA's loaded data (Explorer 3-scenario + difference, GeoTIFF download, Scoreboard raster) | **0.25 – 0.5 d** |
| **Total** | **1.0 – 1.75 dev-days** *(midpoint ~1.25–1.5 d)* |
