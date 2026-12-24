// An assignee field may hold several comma-separated names ("ანა, გიო");
// each name counts as a separate assignee.
export function splitAssignees(value: string | null | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

// The same person is written both ნიკოლოზ and ნიკოლოზი, so the Georgian nominative
// ending is dropped before names are compared.
export const nameKey = (name: string) =>
  name.trim().toLowerCase().replace(/ი$/, "");

// Canonical storage form: trimmed names joined with ", ".
export function normalizeAssignees(value: string): string {
  return splitAssignees(value).join(", ");
}
