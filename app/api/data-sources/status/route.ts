import { NextResponse } from "next/server";
import { ADAPTERS } from "@/lib/demand/adapters";
import { safeLoadStatus } from "@/lib/demand/safe-store";
import type { SourceStatus } from "@/lib/demand/types";

export const dynamic = "force-dynamic";

const DEFAULTS: SourceStatus[] = Object.values(ADAPTERS).map(({ meta }) => ({
  id: meta.id,
  name: meta.name,
  sourceUrl: meta.sourceUrl,
  lastSuccessAt: null,
  lastAttemptAt: null,
  status: "never_run" as const,
  schedule: meta.schedule,
  error: meta.notes,
}));

export async function GET() {
  const stored = (await safeLoadStatus()) as Record<string, SourceStatus>;
  const sources = DEFAULTS.map((d) => stored[d.id] || d);
  return NextResponse.json(
    {
      sources,
      checkedAt: new Date().toISOString(),
      storage: "data/demand/status.json + history/*.jsonl (Node) · lib/demand-cache fallback",
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
