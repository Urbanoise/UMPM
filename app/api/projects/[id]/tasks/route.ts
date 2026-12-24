import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";
import { recorded } from "@/lib/history";
import { isTaskStatus, linkSameNamed, projectExists } from "@/lib/queries";

type Params = { params: Promise<{ id: string }> };

async function create(req: Request, { params }: Params) {
  const projectId = Number((await params).id);
  if (!(await projectExists(projectId))) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const { name, start_date, end_date, status, assignee } = await req.json();
  if (!name?.trim()) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }
  const row = await queryOne<{ id: number }>(
    `INSERT INTO tasks (project_id, name, start_date, end_date, status, assignee)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [
      projectId,
      name.trim(),
      start_date || null,
      end_date || null,
      (await isTaskStatus(status)) ? status : "todo",
      assignee?.trim() || null,
    ]
  );
  await linkSameNamed(projectId, name.trim());
  return NextResponse.json({ id: row!.id }, { status: 201 });
}

export const POST = recorded(create);
