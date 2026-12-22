export type ImportColor = 'yellow' | 'green' | 'blue' | 'pink' | 'orange';
export type ImportedAnnotation = {
  id: string; documentId: string; sourceHash: string; quote: string; prefix: string; suffix: string;
  section: string; start: number; end: number; color: ImportColor; note: string; createdAt: string; updatedAt: string; deletedAt?: string | null;
};
const validColors: ImportColor[] = ['yellow', 'green', 'blue', 'pink', 'orange'];

export function validateImportedAnnotation(value: unknown, documentId: string, now = new Date().toISOString()): ImportedAnnotation {
  if (typeof value !== 'object' || value === null) throw new Error('An annotation record is malformed.');
  const item = value as Partial<ImportedAnnotation>;
  if (typeof item.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(item.id) || item.documentId !== documentId || typeof item.quote !== 'string' || !item.quote || !validColors.includes(item.color as ImportColor) || typeof item.start !== 'number' || typeof item.end !== 'number' || item.end <= item.start) throw new Error('An annotation record has missing or invalid fields.');
  return { id: item.id, documentId, sourceHash: String(item.sourceHash ?? 'imported'), quote: item.quote, prefix: String(item.prefix ?? ''), suffix: String(item.suffix ?? ''), section: String(item.section ?? 'system-design'), start: item.start, end: item.end, color: item.color as ImportColor, note: String(item.note ?? ''), createdAt: String(item.createdAt ?? now), updatedAt: now, deletedAt: item.deletedAt ?? null };
}

export function parseAnnotationExport(parsed: unknown, documentId: string, now = new Date().toISOString()): ImportedAnnotation[] {
  if (typeof parsed !== 'object' || parsed === null || !('version' in parsed) || (parsed as { version?: unknown }).version !== 1 || !('annotations' in parsed)) throw new Error('Expected a version 1 export with an annotations array.');
  const records = (parsed as { annotations: unknown }).annotations;
  if (!Array.isArray(records)) throw new Error('The annotations field must be an array.');
  return records.map((record) => validateImportedAnnotation(record, documentId, now));
}
