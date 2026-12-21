import { Hono } from 'hono';
import path from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { api } from './api/index.ts';
import { schema } from './api/db/index.ts';
import { pgBaseConfig, DB_SCHEMA } from './api/db/connection.ts';
import { apiServerOptions } from './api/server-options.ts';
import { ImpactGeoConfigurationError, scoreboardSpatialConfig, scseSpatialConfig } from './api/views/impact-geo.ts';

// One shared pool; every connection pins the search_path to the API's schema so
// the unqualified tables resolve to (and migrations land in) `catalog`.
const pool = new Pool({ ...pgBaseConfig(), options: `-c search_path=${DB_SCHEMA}` });
await pool.query(`CREATE SCHEMA IF NOT EXISTS "${DB_SCHEMA}"`);

const db = drizzle(pool, { schema });

// Apply pending migrations at boot (idempotent — Drizzle tracks them).
await migrate(db, { migrationsFolder: path.join(import.meta.dir, 'api/db/migrations') });

const app = new Hono({ strict: false });

app.use('*', async (c, next) => {
  c.env = {
    DB: db,
    IXMP4_USERNAME: process.env.IXMP4_USERNAME ?? '',
    IXMP4_PASSWORD: process.env.IXMP4_PASSWORD ?? '',
    SCSE_SPATIAL_URL: process.env.SCSE_SPATIAL_URL,
    SCSE_SPATIAL_PLATFORM: process.env.SCSE_SPATIAL_PLATFORM,
    SCSE_SPATIAL_HIERARCHY_ID: process.env.SCSE_SPATIAL_HIERARCHY_ID,
    SCSE_SPATIAL_SCOREBOARD_HIERARCHY_ID: process.env.SCSE_SPATIAL_SCOREBOARD_HIERARCHY_ID,
  };
  await next();
});

app.route('/', api);

const port = Number(process.env.PORT ?? 8080);
console.log(`PROVIDE API listening on http://0.0.0.0:${port}`);
if (!process.env.SCSE_SPATIAL_URL?.trim()) {
  console.log('Maps: disabled (SCSE_SPATIAL_URL not set)');
} else {
  const spatialEnv = {
    SCSE_SPATIAL_URL: process.env.SCSE_SPATIAL_URL,
    SCSE_SPATIAL_PLATFORM: process.env.SCSE_SPATIAL_PLATFORM,
    SCSE_SPATIAL_HIERARCHY_ID: process.env.SCSE_SPATIAL_HIERARCHY_ID,
    SCSE_SPATIAL_SCOREBOARD_HIERARCHY_ID: process.env.SCSE_SPATIAL_SCOREBOARD_HIERARCHY_ID,
  };
  const readConfig = (label: string, read: () => ReturnType<typeof scseSpatialConfig>) => {
    try {
      return { label, config: read() };
    } catch (error) {
      const detail = error instanceof ImpactGeoConfigurationError ? error.message : 'invalid SCSE_SPATIAL_* configuration';
      return { label, detail };
    }
  };
  const explorer = readConfig('Explorer', () => scseSpatialConfig(spatialEnv));
  const scoreboard = readConfig('Scoreboard', () => scoreboardSpatialConfig(spatialEnv));
  const active = explorer.config ?? scoreboard.config;
  if (active) {
    const hierarchies = [
      explorer.config && `hierarchyId=${explorer.config.hierarchyId}`,
      scoreboard.config && `scoreboardHierarchyId=${scoreboard.config.hierarchyId}`,
    ].filter(Boolean).join(', ');
    console.log(`Maps: scse-spatial (${new URL(active.url).host}, platform=${active.platform}, ${hierarchies})`);
  }
  const failures = [explorer, scoreboard].filter((entry): entry is { label: string; detail: string } => Boolean(entry.detail));
  if (failures.length === 2 && failures[0].detail === failures[1].detail) {
    console.warn(`Maps: misconfigured (${failures[0].detail})`);
  } else if (failures.length > 0) {
    console.warn(`Maps: misconfigured (${failures.map(({ label, detail }) => `${label}: ${detail}`).join('; ')})`);
  }
}

export default apiServerOptions(app.fetch, port);
