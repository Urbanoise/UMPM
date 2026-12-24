import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";
import { saveHistory } from "@/lib/history";
import { acceptDatesAsPlan } from "@/lib/queries";

type Params = { params: Promise<{ id: string }> };

// Take the project's current dates as its plan, for when the client has agreed to
// new deadlines and the old ones no longer mean anything.
export async function POST(_req: Request, { params }: Params) {
  const id = Number((await params).id);
  const project = await queryOne<{ name: string }>(
    "SELECT name FROM projects WHERE id = $1",
    [id]
  );
  if (!project) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  await acceptDatesAsPlan(id);
  await saveHistory([
    {
      project_id: id,
      project_name: project.name,
      kind: "projects",
      item_id: id,
      item_name: project.name,
      action: "plan",
      changes: {},
    },
  ]).catch((err) => console.error("history not recorded", err));
  return NextResponse.json({ ok: true });
}
