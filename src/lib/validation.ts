/**
 * Validation constants synchronized verbatim with firebase-blueprint.json and firestore.rules
 */
export const SCHEMA_LIMITS = {
  EXAM_CODE_MIN: 4,
  EXAM_CODE_MAX: 20,
  EXAM_CODE_REGEX: /^[A-Z0-9_-]+$/,
  TITLE_MAX: 160,
  SUBJECT_MAX: 100,
  DESCRIPTION_MAX: 500,
  FORM_URL_MAX: 1000,
  TEACHER_NAME_MAX: 120,
  DURATION_MIN: 1,
  DURATION_MAX: 360,
  MAX_VIOLATIONS_MIN: 1,
  MAX_VIOLATIONS_MAX: 20,
  STUDENT_NAME_MAX: 120,
  STUDENT_CODE_MAX: 40,
  CLASSROOM_MAX: 40,
  VIOLATION_DETAIL_MAX: 300,
} as const;

export function sanitizeString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function sanitizeExamCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, SCHEMA_LIMITS.EXAM_CODE_MAX);
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}
