import { describe, expect, it } from 'vitest';
import { parseAnnotationExport, validateImportedAnnotation } from './imports';

const documentId = 'system_design_notes.md';
const valid = {
  id: '7a0b7ae3-297e-4e92-9e6d-ef8d7114c7b5', documentId, quote: 'A saved passage', prefix: 'Before ', suffix: ' after',
  section: 'system-design', start: 12, end: 27, color: 'blue', note: 'Remember this', createdAt: '2025-01-01T00:00:00.000Z',
};

describe('annotation import validation', () => {
  it('accepts a valid record and applies the current update timestamp', () => {
    expect(validateImportedAnnotation(valid, documentId, '2025-02-01T00:00:00.000Z')).toMatchObject({ ...valid, updatedAt: '2025-02-01T00:00:00.000Z' });
  });

  it('rejects a malformed UUID, wrong document, and invalid color', () => {
    expect(() => validateImportedAnnotation({ ...valid, id: 'bad' }, documentId)).toThrow();
    expect(() => validateImportedAnnotation({ ...valid, documentId: 'other.md' }, documentId)).toThrow();
    expect(() => validateImportedAnnotation({ ...valid, color: 'purple' }, documentId)).toThrow();
  });

  it('requires version 1 JSON and an annotations array', () => {
    expect(parseAnnotationExport({ version: 1, annotations: [valid] }, documentId)).toHaveLength(1);
    expect(() => parseAnnotationExport({ annotations: [valid] }, documentId)).toThrow(/version 1/);
    expect(() => parseAnnotationExport({ version: 1, annotations: {} }, documentId)).toThrow(/array/);
  });
});
