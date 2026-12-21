# Raster map setup (`scse-spatial`)

The map API fetches GeoTIFF layers from IIASA's `scse-spatial` service behind the app server. Maps are optional: the site and its other API routes run without it. An empty `SCSE_SPATIAL_URL` makes map routes return `503` while other routes keep working.

## Configuration

Configure the API through four environment variables:

```sh
SCSE_SPATIAL_URL=https://spatial.ece.iiasa.ac.at
SCSE_SPATIAL_PLATFORM=sparccle
SCSE_SPATIAL_HIERARCHY_ID=3
SCSE_SPATIAL_SCOREBOARD_HIERARCHY_ID=2
```

- `SCSE_SPATIAL_URL` must use `https:` or `http:` (supporting internal cluster addresses such as `http://scse-spatial:8000`) and must not contain embedded credentials.
- `SCSE_SPATIAL_PLATFORM` selects the platform under `/v1/{platform}/rasters`.
- `SCSE_SPATIAL_HIERARCHY_ID` is the `explorer` raster hierarchy, used by Explorer maps, embeds and downloads. It must be a positive integer.
- `SCSE_SPATIAL_SCOREBOARD_HIERARCHY_ID` is the `scoreboard` raster hierarchy, used by EU Scoreboard raster maps. It must be a positive integer. If it is missing, only Scoreboard raster maps return `503`.

For each map request, the API performs two anonymous hops within one shared 30-second header deadline:

1. `PATCH {SCSE_SPATIAL_URL}/v1/sparccle/rasters?limit=2` with `{ hierarchy_id, parameters }`. Both datasets use normalized names and an integer `year`. For duplicate matches, the API logs `map_duplicate_rasters` and uses the first result.
   - Explorer (hierarchy `3`) sends `scenario`, `geography`, `indicator`, `reference_period`, `temporal`, `spatial`, `percentile` (`50th-percentile`) and `year`.
   - EU Scoreboard (hierarchy `2`) sends only `scenario`, `country`, `indicator` and `year`. Use the country name and the scenario's `rasterName` if set.
2. `GET {SCSE_SPATIAL_URL}/data/{geotiff_path}` (same-origin relative path under `/data/`, `redirect: 'manual'`, without stripping path segments), streaming the GeoTIFF back to the caller.

## API contract

### Failures and timeouts

Map requests share a 30-second deadline to complete the metadata lookup and receive valid GeoTIFF headers. Accepted downloads continue streaming afterward while client disconnects abort the upstream stream.

**Shared server timeout.** If either Explorer or Scoreboard takes more than 45 seconds to respond, the API server returns HTTP 504 with `error`, `code: "REQUEST_TIMEOUT"`, `requestId` and `timeoutMs: 45000`. The same ID appears in `X-Request-ID` and the `api_request_timeout` log. The connection idle timeout is 60 seconds. Production proxies must allow more than 45 seconds for the JSON response to reach the client.

**The Scoreboard route** returns only `error` for raster failures it handles. A missing layer returns HTTP 200 with `status: "empty"`. Missing configuration returns 503, a 30-second map timeout returns 504 and other upstream failures return 502.

**Explorer** returns `error`, `code` and `requestId` for configuration and upstream failures on `/api/impact-geo`. The same ID appears in `X-Request-ID` and the `map_request_failed` log. Logs include the operation (`LookupRaster` or `FetchGeoTiff`), selection, `spatialHost`, `platform`, `hierarchyId`, elapsed time and incoming `CF-Ray` when present. Logs exclude credentials, upstream response bodies and unexpected exception messages.

| Code | HTTP status | Meaning |
| --- | --- | --- |
| `MAP_TIMEOUT` | 504 | `scse-spatial` exceeded its 30s deadline; `timeoutMs` gives the limit. |
| `MAP_NETWORK_ERROR` | 502 | Connecting to `scse-spatial` or reading its response failed. |
| `MAP_HTTP_ERROR` | 502 | `scse-spatial` returned a failed status or unexpected redirect; `upstreamStatus` gives it. |
| `MAP_ASSET_NOT_FOUND` | 502 | Hop 1 advertised a `geotiff_path`, but Hop 2 `/data/` returned HTTP 404. |
| `MAP_INVALID_RESPONSE` | 502 | `scse-spatial` returned invalid JSON, an unsafe `geotiff_path`, or a non-TIFF response. |
| `MAP_CONFIGURATION_ERROR` | 503 | The API's `SCSE_SPATIAL_*` configuration is missing or invalid. |
| `MAP_UPSTREAM_ERROR` | 502 | An unexpected map request failure occurred. |

### Map requests and GeoTIFF downloads

Explorer maps and their embeds offer the fixed years 2030, 2050, 2070, 2090, 2100, 2200 and 2300 (default 2030). They request the selected year directly. Missing layers (`results: []` or null `geotiff_path`) return HTTP 404 with `isExpected: true`. Service failures show a Retry button.

Grid responses and Scoreboard raster/empty responses emit `Cache-Control: no-store` so stale or empty maps are not pinned across updates.

Add `format=geotiff` (with omitted resolution or `resolution=native`) to download the GeoTIFF as a `.tif` attachment. NetCDF (`format=netcdf`) is no longer supported and returns HTTP `400`. Map and download requests on `/api/impact-geo` require `instance=provide-internal`.
