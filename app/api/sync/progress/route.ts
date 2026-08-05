import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { learnerProgress } from "@/db/schema";
import { academyStateSchema } from "@/src/lib/schemas";

const MAX_STATE_BYTES = 1_500_000;
const ALLOWED_ORIGINS = new Set([
  "https://salbamtech.github.io",
  "https://cpc-academy-30-day.abdulfatahkayode.chatgpt.site",
  "http://127.0.0.1:4173",
  "http://localhost:4173",
  "http://localhost:3000",
]);

function corsHeaders(request: Request) {
  const origin = request.headers.get("origin");
  const headers = new Headers({
    "Access-Control-Allow-Headers": "authorization, content-type",
    "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
    "Cache-Control": "no-store",
    Vary: "Origin",
  });
  if (origin && ALLOWED_ORIGINS.has(origin))
    headers.set("Access-Control-Allow-Origin", origin);
  return headers;
}

function json(request: Request, body: unknown, status = 200) {
  return Response.json(body, { status, headers: corsHeaders(request) });
}

function originAllowed(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || ALLOWED_ORIGINS.has(origin);
}

function readSyncToken(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : "";
  return /^[A-Za-z0-9_-]{32,160}$/.test(token) ? token : null;
}

async function hashToken(token: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export async function OPTIONS(request: Request) {
  if (!originAllowed(request))
    return json(request, { error: "Forbidden" }, 403);
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export async function GET(request: Request) {
  if (!originAllowed(request))
    return json(request, { error: "Forbidden" }, 403);
  const token = readSyncToken(request);
  if (!token) return json(request, { error: "Invalid sync key" }, 401);

  try {
    const syncKeyHash = await hashToken(token);
    const [record] = await getDb()
      .select()
      .from(learnerProgress)
      .where(eq(learnerProgress.syncKeyHash, syncKeyHash))
      .limit(1);

    if (!record) return json(request, { found: false, revision: 0 });
    return json(request, {
      found: true,
      state: JSON.parse(record.stateJson),
      revision: record.revision,
      updatedAt: record.updatedAt,
    });
  } catch (error) {
    console.error("Progress read failed", error);
    return json(request, { error: "Progress is temporarily unavailable" }, 500);
  }
}

export async function PUT(request: Request) {
  if (!originAllowed(request))
    return json(request, { error: "Forbidden" }, 403);
  const token = readSyncToken(request);
  if (!token) return json(request, { error: "Invalid sync key" }, 401);

  try {
    const rawBody = await request.text();
    if (rawBody.length > MAX_STATE_BYTES)
      return json(request, { error: "Progress record is too large" }, 413);

    const payload = JSON.parse(rawBody) as {
      state?: unknown;
      revision?: unknown;
    };
    const parsedState = academyStateSchema.safeParse(payload.state);
    if (!parsedState.success)
      return json(request, { error: "Invalid progress record" }, 400);
    const clientRevision =
      typeof payload.revision === "number" && payload.revision >= 0
        ? Math.floor(payload.revision)
        : 0;

    const syncKeyHash = await hashToken(token);
    const now = new Date().toISOString();
    const stateJson = JSON.stringify(parsedState.data);
    const db = getDb();
    const [existing] = await db
      .select()
      .from(learnerProgress)
      .where(eq(learnerProgress.syncKeyHash, syncKeyHash))
      .limit(1);

    if (!existing) {
      if (clientRevision !== 0)
        return json(request, { error: "Sync revision conflict" }, 409);
      await db.insert(learnerProgress).values({
        syncKeyHash,
        stateJson,
        revision: 1,
        createdAt: now,
        updatedAt: now,
      });
      return json(request, { saved: true, revision: 1, updatedAt: now });
    }

    if (clientRevision !== existing.revision)
      return json(
        request,
        {
          error: "Sync revision conflict",
          state: JSON.parse(existing.stateJson),
          revision: existing.revision,
          updatedAt: existing.updatedAt,
        },
        409,
      );

    const nextRevision = existing.revision + 1;
    const updated = await db
      .update(learnerProgress)
      .set({ stateJson, revision: nextRevision, updatedAt: now })
      .where(
        and(
          eq(learnerProgress.syncKeyHash, syncKeyHash),
          eq(learnerProgress.revision, existing.revision),
        ),
      )
      .returning({ revision: learnerProgress.revision });

    if (!updated.length)
      return json(request, { error: "Sync revision conflict" }, 409);
    return json(request, {
      saved: true,
      revision: nextRevision,
      updatedAt: now,
    });
  } catch (error) {
    console.error("Progress write failed", error);
    return json(request, { error: "Progress is temporarily unavailable" }, 500);
  }
}
