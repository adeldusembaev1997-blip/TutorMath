/** Parse JSON-serialized tutor subjects stored in SQLite String column. */
export function parseSubjects(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return raw
      ? raw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
  }
}

export function serializeSubjects(subjects?: string[]): string {
  const clean = subjects?.map((s) => s.trim()).filter(Boolean) ?? [];
  return JSON.stringify(clean.length > 0 ? clean : ['Математика']);
}
