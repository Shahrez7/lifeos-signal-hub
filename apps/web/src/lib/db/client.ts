import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

let _client: ReturnType<typeof postgres> | undefined;
let _db: ReturnType<typeof drizzle<typeof schema>> | undefined;

export function getDb() {
  if (!_db) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL not set");

    const connectTimeoutRaw = process.env.DATABASE_CONNECT_TIMEOUT_SECONDS;
    const parsed =
      connectTimeoutRaw === undefined || connectTimeoutRaw === ""
        ? undefined
        : Number(connectTimeoutRaw);
    const connect_timeout =
      parsed !== undefined && Number.isFinite(parsed) && parsed > 0
        ? Math.floor(parsed)
        : process.env.NODE_ENV === "development"
          ? 10
          : undefined;

    _client = postgres(url, {
      max: 5,
      idle_timeout: 20,
      ...(connect_timeout !== undefined ? { connect_timeout } : {}),
    });
    _db = drizzle(_client, { schema });
  }
  return _db;
}

export const db = new Proxy({} as ReturnType<typeof drizzle<typeof schema>>, {
  get(_, prop, receiver) {
    return Reflect.get(getDb(), prop, receiver);
  },
});
