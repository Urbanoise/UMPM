// Creates the Postgres schema, and optionally imports a dump of the old local
// SQLite database.
//
//   node scripts/setup-db.mjs           # schema only
//   node scripts/setup-db.mjs --seed    # schema + import data/seed.json
//
// Reads DATABASE_URL from the environment, falling back to .env.local.
// Safe to re-run: the schema is created IF NOT EXISTS, and seeding is skipped
// when the projects table already has rows.
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

try {
  process.loadEnvFile(".env.local");
} catch {
  // No .env.local — DATABASE_URL is expected to be in the environment already.
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set (put it in .env.local)");
  process.exit(1);
}
const sql = neon(url);

await sql`
  CREATE TABLE IF NOT EXISTS projects (
    id          SERIAL PRIMARY KEY,
    name        TEXT NOT NULL,
    description TEXT,
    start_date  TEXT NOT NULL,
    end_date    TEXT NOT NULL,
    status      TEXT NOT NULL DEFAULT 'planned',
    responsible TEXT,
    color_slot  INTEGER NOT NULL DEFAULT 0,
    sort_order  INTEGER,
    tentative   INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
  )
`;
await sql`
  CREATE TABLE IF NOT EXISTS milestones (
    id         SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    due_date   TEXT NOT NULL,
    done       INTEGER NOT NULL DEFAULT 0
  )
`;
await sql`
  CREATE TABLE IF NOT EXISTS tasks (
    id         SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    start_date TEXT,
    end_date   TEXT,
    status     TEXT NOT NULL DEFAULT 'todo',
    assignee   TEXT,
    note       TEXT
  )
`;
// CREATE TABLE IF NOT EXISTS leaves a table from before this column as it was.
await sql`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS note TEXT`;
// The explicit link replaces matching by name. Same-named pairs are carried over
// once, when the column first appears, so a later run cannot undo a deliberate
// unlink.
const [{ linked_before }] = await sql`
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_name = 'milestones' AND column_name = 'task_id'
  ) AS linked_before
`;
await sql`
  ALTER TABLE milestones ADD COLUMN IF NOT EXISTS task_id INTEGER
    REFERENCES tasks(id) ON DELETE SET NULL
`;
await sql`
  CREATE UNIQUE INDEX IF NOT EXISTS milestones_task_id_key ON milestones (task_id)
`;
if (!linked_before) {
  const linked = await sql`
    WITH pair AS (
      SELECT MIN(m.id) AS milestone_id, MIN(t.id) AS task_id
        FROM milestones m
        JOIN tasks t ON t.project_id = m.project_id AND t.name = m.name
       GROUP BY m.project_id, m.name
    )
    UPDATE milestones SET task_id = pair.task_id
      FROM pair
     WHERE milestones.id = pair.milestone_id
    RETURNING milestones.id
  `;
  console.log(`linked ${linked.length} same-named deliverable(s) to their tasks`);
}
await sql`
  CREATE TABLE IF NOT EXISTS task_categories (
    id   SERIAL PRIMARY KEY,
    name TEXT NOT NULL
  )
`;
// The staff directory, filled by scripts/import-people.mjs.
await sql`
  CREATE TABLE IF NOT EXISTS people (
    id            SERIAL PRIMARY KEY,
    first_name    TEXT NOT NULL,
    first_name_en TEXT NOT NULL,
    full_name     TEXT NOT NULL,
    full_name_en  TEXT NOT NULL,
    email         TEXT NOT NULL UNIQUE
  )
`;
// What has been mailed to whom (lib/notifications.ts). Assignments that exist
// when the table first appears count as already told, so switching mail on does
// not send everyone their whole backlog.
const [{ notified_before }] = await sql`
  SELECT EXISTS (
    SELECT 1 FROM information_schema.tables WHERE table_name = 'notifications'
  ) AS notified_before
`;
if (!notified_before) {
  // One transaction: a table left behind without its seed would never be seeded
  // by a later run, and the whole backlog would go out as new assignments.
  const [, seeded] = await sql.transaction([
    sql`
      CREATE TABLE notifications (
        id       SERIAL PRIMARY KEY,
        kind     TEXT NOT NULL,
        item     TEXT NOT NULL,
        person   TEXT NOT NULL,
        due_date TEXT NOT NULL DEFAULT '',
        sent_at  TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS'),
        UNIQUE (kind, item, person, due_date)
      )
    `,
    sql`
      INSERT INTO notifications (kind, item, person)
      SELECT DISTINCT 'assigned', 't' || t.id, trim(who)
        FROM tasks t, unnest(string_to_array(t.assignee, ',')) AS who
       WHERE trim(who) <> ''
      RETURNING id
    `,
  ]);
  console.log(`marked ${seeded.length} existing assignment(s) as already notified`);
}
// The dates each assignee was last told, on their assignment row. A row without
// them counts as told the task's current dates, so this mails nobody.
await sql`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS dates TEXT`;
await sql`
  UPDATE notifications n
     SET dates = COALESCE(t.start_date, '') || '|' || COALESCE(t.end_date, '')
    FROM tasks t
   WHERE n.kind = 'assigned' AND n.dates IS NULL AND n.item = 't' || t.id
`;
// The end date each row was first given, so that a moved deadline shows how far it
// slipped. A trigger fills it in, so no route has to remember to. Rows from before
// the column count as on plan.
for (const table of ["projects", "tasks", "milestones"]) {
  const due = table === "milestones" ? "due_date" : "end_date";
  await sql.query(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS planned_end TEXT`);
  await sql.query(
    `UPDATE ${table} SET planned_end = ${due} WHERE planned_end IS NULL AND ${due} IS NOT NULL`
  );
}
await sql`
  CREATE OR REPLACE FUNCTION keep_planned_end() RETURNS trigger AS $$
  BEGIN
    IF NEW.planned_end IS NULL THEN
      NEW.planned_end := to_jsonb(NEW) ->> TG_ARGV[0];
    END IF;
    RETURN NEW;
  END
  $$ LANGUAGE plpgsql
`;
for (const table of ["projects", "tasks", "milestones"]) {
  const due = table === "milestones" ? "due_date" : "end_date";
  await sql.query(
    `CREATE OR REPLACE TRIGGER keep_planned_end BEFORE INSERT OR UPDATE ON ${table}
       FOR EACH ROW EXECUTE FUNCTION keep_planned_end('${due}')`
  );
}
// Who changed what (lib/history.ts). No foreign key: the record outlives the row.
await sql`
  CREATE TABLE IF NOT EXISTS history (
    id           SERIAL PRIMARY KEY,
    at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    actor        TEXT NOT NULL,
    project_id   INTEGER NOT NULL,
    project_name TEXT NOT NULL,
    kind         TEXT NOT NULL,
    item_id      INTEGER NOT NULL,
    item_name    TEXT NOT NULL,
    action       TEXT NOT NULL,
    changes      JSONB NOT NULL DEFAULT '{}'
  )
`;
await sql`CREATE INDEX IF NOT EXISTS history_project ON history (project_id, id)`;
// What was agreed about a project at a Monday meeting; `week` is that Monday.
await sql`
  CREATE TABLE IF NOT EXISTS meeting_notes (
    id         SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    week       TEXT NOT NULL,
    text       TEXT NOT NULL,
    author     TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (project_id, week)
  )
`;
// The Google account that puts deadlines in the managers' calendars (lib/calendarSync.ts).
// One row at most. `token` is encrypted with AUTH_SECRET.
await sql`
  CREATE TABLE IF NOT EXISTS calendar_connection (
    id           INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    email        TEXT NOT NULL,
    token        TEXT NOT NULL,
    calendar_id  TEXT,
    managers     BOOLEAN NOT NULL DEFAULT false,
    dirty        BOOLEAN NOT NULL DEFAULT false,
    locked_until TIMESTAMPTZ NOT NULL DEFAULT now(),
    synced_at    TIMESTAMPTZ,
    error        TEXT
  )
`;
await sql`
  CREATE TABLE IF NOT EXISTS calendar_events (
    item     TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    content  TEXT NOT NULL DEFAULT ''
  )
`;
console.log("schema ready");

if (process.argv.includes("--seed")) {
  const [{ count }] = await sql`SELECT COUNT(*)::int AS count FROM projects`;
  if (count > 0) {
    console.log(`skipping seed — projects already has ${count} row(s)`);
  } else {
    const seed = JSON.parse(readFileSync("data/seed.json", "utf8"));
    for (const p of seed.projects) {
      await sql.query(
        `INSERT INTO projects (id, name, description, start_date, end_date, status, responsible, color_slot, sort_order, tentative, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          p.id,
          p.name,
          p.description,
          p.start_date,
          p.end_date,
          p.status,
          p.responsible,
          p.color_slot,
          p.sort_order,
          p.tentative,
          p.created_at,
        ]
      );
    }
    for (const m of seed.milestones) {
      await sql.query(
        "INSERT INTO milestones (id, project_id, name, due_date, done) VALUES ($1, $2, $3, $4, $5)",
        [m.id, m.project_id, m.name, m.due_date, m.done]
      );
    }
    for (const t of seed.tasks) {
      await sql.query(
        `INSERT INTO tasks (id, project_id, name, start_date, end_date, status, assignee)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [t.id, t.project_id, t.name, t.start_date, t.end_date, t.status, t.assignee]
      );
    }
    // Rows were inserted with their original ids, so the SERIAL sequences are
    // still at 1 and would collide on the next insert. Fast-forward them.
    for (const table of ["projects", "milestones", "tasks"]) {
      await sql.query(
        `SELECT setval(pg_get_serial_sequence($1, 'id'),
                       COALESCE((SELECT MAX(id) FROM ${table}), 1))`,
        [table]
      );
    }
    console.log(
      `seeded ${seed.projects.length} projects, ${seed.milestones.length} milestones, ${seed.tasks.length} tasks`
    );
  }
}
