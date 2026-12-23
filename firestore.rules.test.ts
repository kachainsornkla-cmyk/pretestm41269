/**
 * Dirty Dozen Security Test Specification for ExamLock Firestore Rules.
 * Documents the 12 adversarial payloads that must result in PERMISSION_DENIED.
 */

export interface AdversarialCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actorUid: string;
  emailVerified: boolean;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: AdversarialCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Exam Create',
    operation: 'create',
    path: '/exams/EX1001',
    actorUid: 'attacker_uid',
    emailVerified: true,
    payload: { examCode: 'EX1001', teacherId: 'victim_teacher_uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on Exam Create',
    operation: 'create',
    path: '/exams/EX1002',
    actorUid: 'teacher_1',
    emailVerified: true,
    payload: { examCode: 'EX1002', teacherId: 'teacher_1', isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: '/exams/EX1003',
    actorUid: 'teacher_1',
    emailVerified: true,
    payload: { examCode: 'EX1003', teacherId: 'teacher_1', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Blanket Exam Collection Scraping',
    operation: 'list',
    path: '/exams',
    actorUid: 'student_1',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Orphaned Session Creation Without Parent Exam',
    operation: 'create',
    path: '/exams/NONEXISTENT/sessions/student_1',
    actorUid: 'student_1',
    emailVerified: true,
    payload: { sessionId: 'student_1', examCode: 'NONEXISTENT', studentUid: 'student_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Inactive Exam Session Creation',
    operation: 'create',
    path: '/exams/CLOSED1/sessions/student_1',
    actorUid: 'student_1',
    emailVerified: true,
    payload: { sessionId: 'student_1', examCode: 'CLOSED1', studentUid: 'student_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Student Self-Unlock Cheat',
    operation: 'update',
    path: '/exams/EX1001/sessions/student_1',
    actorUid: 'student_1',
    emailVerified: true,
    payload: { status: 'in_progress' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Violation Counter Reset Cheat',
    operation: 'update',
    path: '/exams/EX1001/sessions/student_1',
    actorUid: 'student_1',
    emailVerified: true,
    payload: { violationCount: 0, tabSwitchCount: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Terminal State Modification After Submit',
    operation: 'update',
    path: '/exams/EX1001/sessions/student_1',
    actorUid: 'student_1',
    emailVerified: true,
    payload: { status: 'in_progress' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Cross-Student Session Read',
    operation: 'get',
    path: '/exams/EX1001/sessions/student_2',
    actorUid: 'student_1',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Violation Audit Log Tampering',
    operation: 'update',
    path: '/exams/EX1001/sessions/student_1/violations/v1',
    actorUid: 'student_1',
    emailVerified: true,
    payload: { detail: 'edited' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unverified Email & Oversized Field Poisoning',
    operation: 'create',
    path: '/exams/EX1004',
    actorUid: 'teacher_unverified',
    emailVerified: false,
    payload: { examCode: 'EX1004', title: 'X'.repeat(2000) },
    expected: 'PERMISSION_DENIED',
  },
];
