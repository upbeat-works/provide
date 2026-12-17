import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type * as schema from './db/schema';

export type Db = NodePgDatabase<typeof schema>;

export type Env = {
  Bindings: {
    DB: Db;
    IXMP4_USERNAME: string;
    IXMP4_PASSWORD: string;
    SCSE_SPATIAL_URL?: string;
    SCSE_SPATIAL_PLATFORM?: string;
    SCSE_SPATIAL_HIERARCHY_ID?: string;
    SCSE_SPATIAL_SCOREBOARD_HIERARCHY_ID?: string;
  };
};

export interface Ixmp4Instance {
  slug: string;
  name: string;
  url: string;
  managerUrl: string;
  // The project this instance's data belongs to (PROVIDE, SPARCCLE, …). Not a
  // run tag — the instance IS the project.
  project?: string;
}
