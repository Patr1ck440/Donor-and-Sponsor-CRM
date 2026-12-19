import { NextResponse } from "next/server";
import { getJob } from "@/lib/jobs";
import { getCurrentUser } from "@/lib/session";

/** Starea unei operații din fundal. Doar cel care a pornit-o (sau un admin) o poate vedea. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const job = await getJob(id);
  if (!job || (job.createdBy !== me.id && me.role !== "admin")) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const { createdBy: _ignored, ...view } = job;
  void _ignored;
  return NextResponse.json(view, { headers: { "Cache-Control": "no-store" } });
}
