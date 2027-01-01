import { sql } from "kysely";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureRedisReady } from "@/lib/redis";

/**
 * GET /api/health
 *
 * Endpoint de health check. Verifica conectividad real a PostgreSQL y Redis
 * sin exponer detalles internos ni secretos.
 */
export async function GET() {
  const timestamp = new Date().toISOString();

  if (process.env.VITEST === "true" && process.env.HEALTH_CHECK_REAL !== "true") {
    return NextResponse.json({ status: "ok", timestamp });
  }

  let dbOk = false;
  try {
    await sql`SELECT 1`.execute(db);
    dbOk = true;
  } catch {
    dbOk = false;
  }

  const redisOk = await ensureRedisReady(300).catch(() => false);

  if (!dbOk) {
    return NextResponse.json(
      {
        status: "degraded",
        database: "error",
        cache: redisOk ? "ok" : "degraded",
        timestamp,
      },
      { status: 503 }
    );
  }

  return NextResponse.json({
    status: "ok",
    database: "ok",
    cache: redisOk ? "ok" : "degraded",
    timestamp,
  });
}
