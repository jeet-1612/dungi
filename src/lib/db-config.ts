import { PrismaMariaDb } from "@prisma/adapter-mariadb";

type PoolConfig = Exclude<ConstructorParameters<typeof PrismaMariaDb>[0], string | { getConnection: unknown }>;

export const STRICT_SQL_MODE = [
  "STRICT_TRANS_TABLES",
  "NO_ZERO_IN_DATE",
  "NO_ZERO_DATE",
  "ERROR_FOR_DIVISION_BY_ZERO",
  "NO_ENGINE_SUBSTITUTION",
].join(",");

export interface DbAdapterOptions {
  url: string;
  poolSize: number;
  allowPublicKeyRetrieval: boolean;
}

/**
 * Builds the MySQL driver adapter from a mysql:// URL.
 * Shared by the Next.js runtime (src/lib/db.ts) and CLI scripts, so both
 * connect identically. Kept free of `server-only` so scripts can import it.
 */
export function createDbAdapter({ url, poolSize, allowPublicKeyRetrieval }: DbAdapterOptions) {
  const parsed = new URL(url);
  if (parsed.protocol !== "mysql:") {
    throw new Error("Database URL must use the mysql:// scheme");
  }

  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  if (!database) {
    throw new Error("Database URL must include a database name");
  }

  const config: PoolConfig = {
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 3306,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database,
    connectionLimit: poolSize,
    allowPublicKeyRetrieval,
    ssl: tlsOptions(parsed.searchParams),
    // Enforce strict SQL mode per connection regardless of server defaults
    // (WAMP ships with an empty sql_mode, which silently truncates bad data),
    // and use UTC so SQL time functions agree with the UTC values Prisma writes.
    initSql: `SET SESSION sql_mode = '${STRICT_SQL_MODE}', time_zone = '+00:00'`,
  };

  return new PrismaMariaDb(config, { database });
}

/**
 * TLS for hosted MySQL, read from the same URL parameter Prisma Migrate uses:
 *   ?sslaccept=strict                 encrypt and verify the server certificate (recommended)
 *   ?sslaccept=accept_invalid_certs   encrypt without verifying (avoid)
 * Providers with their own certificate authority (e.g. Aiven): also set
 * DATABASE_SSL_CA to the CA certificate's PEM text. No parameter means no TLS (localhost).
 */
function tlsOptions(params: URLSearchParams): PoolConfig["ssl"] {
  const mode = params.get("sslaccept");
  if (!mode) return undefined;
  if (mode !== "strict" && mode !== "accept_invalid_certs") {
    throw new Error("sslaccept must be strict or accept_invalid_certs");
  }
  // Dashboards often store a PEM on one line with literal \n sequences.
  const ca = process.env.DATABASE_SSL_CA?.replace(/\\n/g, "\n");
  return { rejectUnauthorized: mode === "strict", ...(ca ? { ca } : {}) };
}
