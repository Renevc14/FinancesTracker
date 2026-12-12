import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import fs from "node:fs";
import path from "node:path";
import {
  assertVercelUsesTurso,
  databaseAuthToken,
  databaseUrl,
} from "./env";
import * as schema from "./schema";

export type AppDatabase = LibSQLDatabase<typeof schema>;

declare global {
  // eslint-disable-next-line no-var
  var __portfolioDb: AppDatabase | undefined;
  // eslint-disable-next-line no-var
  var __portfolioClient: Client | undefined;
}

function resolveDatabaseUrl(): string {
  const url = databaseUrl();
  assertVercelUsesTurso(url);
  if (url.startsWith("file:")) {
    const filePath = url.replace(/^file:/, "");
    const absolute = path.isAbsolute(filePath)
      ? filePath
      : path.join(/* turbopackIgnore: true */ process.cwd(), filePath);
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    return `file:${absolute}`;
  }
  return url;
}

export function getLibsqlClient(): Client {
  if (globalThis.__portfolioClient) return globalThis.__portfolioClient;
  const url = resolveDatabaseUrl();
  const client = createClient({
    url,
    authToken: databaseAuthToken(),
  });
  globalThis.__portfolioClient = client;
  return client;
}

function createDb(): AppDatabase {
  return drizzle(getLibsqlClient(), { schema });
}

export const db: AppDatabase = globalThis.__portfolioDb ?? createDb();

if (process.env.NODE_ENV !== "production") {
  globalThis.__portfolioDb = db;
}

export { schema };
