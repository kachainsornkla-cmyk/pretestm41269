import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  clampNumber,
  sanitizeExamCode,
  sanitizeString,
  SCHEMA_LIMITS,
} from './validation';
import type {
  ExamConfig,
  ExamSession,
  SessionStatus,
  ViolationEvent,
  ViolationType,
} from '../types/exam';

export interface CreateExamInput {
  examCode: string;
  title: string;
  subject: string;
  description: string;
  formUrl: string;
  teacherId: string;
  teacherName: string;
  durationMinutes: number;
  maxViolations: number;
  isActive: boolean;
  requireFullscreen: boolean;
  detectTabSwitch: boolean;
  detectScreenshot: boolean;
  blockShortcuts: boolean;
  showWatermark: boolean;
}

export async function createExam(input: CreateExamInput): Promise<ExamConfig> {
  const examCode = sanitizeExamCode(input.examCode);
  const path = `exams/${examCode}`;
  const examRef = doc(db, 'exams', examCode);

  const payload = {
    examCode,
    title: sanitizeString(input.title, SCHEMA_LIMITS.TITLE_MAX) || 'แบบทดสอบออนไลน์',
    subject: sanitizeString(input.subject, SCHEMA_LIMITS.SUBJECT_MAX),
    description: sanitizeString(input.description, SCHEMA_LIMITS.DESCRIPTION_MAX),
    formUrl: sanitizeString(input.formUrl, SCHEMA_LIMITS.FORM_URL_MAX),
    teacherId: input.teacherId,
    teacherName: sanitizeString(input.teacherName, SCHEMA_LIMITS.TEACHER_NAME_MAX) || 'ผู้สอน',
    durationMinutes: clampNumber(
      input.durationMinutes,
      SCHEMA_LIMITS.DURATION_MIN,
      SCHEMA_LIMITS.DURATION_MAX,
    ),
    maxViolations: clampNumber(
      input.maxViolations,
      SCHEMA_LIMITS.MAX_VIOLATIONS_MIN,
      SCHEMA_LIMITS.MAX_VIOLATIONS_MAX,
    ),
    isActive: Boolean(input.isActive),
    requireFullscreen: Boolean(input.requireFullscreen),
    detectTabSwitch: Boolean(input.detectTabSwitch),
    detectScreenshot: Boolean(input.detectScreenshot),
    blockShortcuts: Boolean(input.blockShortcuts),
    showWatermark: Boolean(input.showWatermark),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(examRef);
    if (existing.exists()) {
      throw new Error('รหัสห้องสอบนี้ถูกใช้งานแล้ว กรุณาเปลี่ยนรหัสใหม่');
    }
    await setDoc(examRef, payload);
    return { ...payload, createdAt: null, updatedAt: null };
  } catch (error) {
    if (error instanceof Error && error.message.includes('รหัสห้องสอบนี้ถูกใช้งานแล้ว')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateExamConfig(
  examCode: string,
  updates: Omit<CreateExamInput, 'examCode' | 'teacherId'>,
): Promise<void> {
  const cleanCode = sanitizeExamCode(examCode);
  const path = `exams/${cleanCode}`;
  try {
    await updateDoc(doc(db, 'exams', cleanCode), {
      title: sanitizeString(updates.title, SCHEMA_LIMITS.TITLE_MAX) || 'แบบทดสอบออนไลน์',
      subject: sanitizeString(updates.subject, SCHEMA_LIMITS.SUBJECT_MAX),
      description: sanitizeString(updates.description, SCHEMA_LIMITS.DESCRIPTION_MAX),
      formUrl: sanitizeString(updates.formUrl, SCHEMA_LIMITS.FORM_URL_MAX),
      teacherName: sanitizeString(updates.teacherName, SCHEMA_LIMITS.TEACHER_NAME_MAX) || 'ผู้สอน',
      durationMinutes: clampNumber(
        updates.durationMinutes,
        SCHEMA_LIMITS.DURATION_MIN,
        SCHEMA_LIMITS.DURATION_MAX,
      ),
      maxViolations: clampNumber(
        updates.maxViolations,
        SCHEMA_LIMITS.MAX_VIOLATIONS_MIN,
        SCHEMA_LIMITS.MAX_VIOLATIONS_MAX,
      ),
      isActive: Boolean(updates.isActive),
      requireFullscreen: Boolean(updates.requireFullscreen),
      detectTabSwitch: Boolean(updates.detectTabSwitch),
      detectScreenshot: Boolean(updates.detectScreenshot),
      blockShortcuts: Boolean(updates.blockShortcuts),
      showWatermark: Boolean(updates.showWatermark),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleExamActive(examCode: string, isActive: boolean): Promise<void> {
  const cleanCode = sanitizeExamCode(examCode);
  const path = `exams/${cleanCode}`;
  try {
    await updateDoc(doc(db, 'exams', cleanCode), {
      isActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteExam(examCode: string): Promise<void> {
  const cleanCode = sanitizeExamCode(examCode);
  const path = `exams/${cleanCode}`;
  try {
    await deleteDoc(doc(db, 'exams', cleanCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getExamByCode(rawCode: string): Promise<ExamConfig | null> {
  const examCode = sanitizeExamCode(rawCode);
  if (examCode.length < SCHEMA_LIMITS.EXAM_CODE_MIN) return null;
  const path = `exams/${examCode}`;
  try {
    const snap = await getDoc(doc(db, 'exams', examCode));
    if (!snap.exists()) return null;
    return snap.data() as ExamConfig;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeTeacherExams(
  teacherId: string,
  onData: (exams: ExamConfig[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = 'exams';
  const q = query(
    collection(db, path),
    where('teacherId', '==', teacherId),
    limit(50),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as ExamConfig);
      list.sort((a, b) => {
        const aMs = a.createdAt?.toMillis() ?? 0;
        const bMs = b.createdAt?.toMillis() ?? 0;
        return bMs - aMs;
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    },
  );
}

export async function getOrCreateStudentSession(
  exam: ExamConfig,
  studentUid: string,
  studentName: string,
  studentCode: string,
  classroom: string,
): Promise<ExamSession> {
  const path = `exams/${exam.examCode}/sessions/${studentUid}`;
  const sessionRef = doc(db, 'exams', exam.examCode, 'sessions', studentUid);

  try {
    const snap = await getDoc(sessionRef);
    if (snap.exists()) {
      return snap.data() as ExamSession;
    }

    const newSession = {
      sessionId: studentUid,
      examCode: exam.examCode,
      teacherId: exam.teacherId,
      studentUid,
      studentName: sanitizeString(studentName, SCHEMA_LIMITS.STUDENT_NAME_MAX) || 'นักเรียน',
      studentCode: sanitizeString(studentCode, SCHEMA_LIMITS.STUDENT_CODE_MAX) || 'N/A',
      classroom: sanitizeString(classroom, SCHEMA_LIMITS.CLASSROOM_MAX),
      status: 'in_progress' as SessionStatus,
      violationCount: 0,
      tabSwitchCount: 0,
      fullscreenExitCount: 0,
      screenshotAttemptCount: 0,
      shortcutAttemptCount: 0,
      totalAwaySeconds: 0,
      startedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(sessionRef, newSession);
    return {
      ...newSession,
      startedAt: null,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function recordStudentViolation(params: {
  examCode: string;
  sessionId: string;
  studentUid: string;
  currentCounts: {
    violationCount: number;
    tabSwitchCount: number;
    fullscreenExitCount: number;
    screenshotAttemptCount: number;
    shortcutAttemptCount: number;
    totalAwaySeconds: number;
  };
  type: ViolationType;
  detail: string;
  awaySeconds: number;
  shouldLock: boolean;
  sessionStatus: SessionStatus;
}): Promise<ViolationEvent> {
  const {
    examCode,
    sessionId,
    studentUid,
    currentCounts,
    type,
    detail,
    awaySeconds,
    shouldLock,
    sessionStatus,
  } = params;

  const cleanAway = clampNumber(awaySeconds, 0, 86400);
  const cleanDetail = sanitizeString(detail, SCHEMA_LIMITS.VIOLATION_DETAIL_MAX) || type;
  const violationId = `v_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const violationPath = `exams/${examCode}/sessions/${sessionId}/violations/${violationId}`;

  const eventPayload = {
    violationId,
    examCode,
    sessionId,
    studentUid,
    type,
    detail: cleanDetail,
    awaySeconds: cleanAway,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(
      doc(db, 'exams', examCode, 'sessions', sessionId, 'violations', violationId),
      eventPayload,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, violationPath);
  }

  if (sessionStatus === 'in_progress') {
    const sessionPath = `exams/${examCode}/sessions/${sessionId}`;
    const nextCounts = {
      violationCount: Math.min(1000, currentCounts.violationCount + 1),
      tabSwitchCount: Math.min(
        1000,
        currentCounts.tabSwitchCount + (type === 'TAB_SWITCH' || type === 'WINDOW_BLUR' ? 1 : 0),
      ),
      fullscreenExitCount: Math.min(
        1000,
        currentCounts.fullscreenExitCount +
          (type === 'EXIT_FULLSCREEN' || type === 'WINDOW_RESIZE' ? 1 : 0),
      ),
      screenshotAttemptCount: Math.min(
        1000,
        currentCounts.screenshotAttemptCount + (type === 'SCREENSHOT_ATTEMPT' ? 1 : 0),
      ),
      shortcutAttemptCount: Math.min(
        1000,
        currentCounts.shortcutAttemptCount +
          (type === 'SHORTCUT_BLOCKED' || type === 'DEVTOOLS_DETECTED' ? 1 : 0),
      ),
      totalAwaySeconds: Math.min(86400, currentCounts.totalAwaySeconds + cleanAway),
      status: (shouldLock ? 'locked' : 'in_progress') as SessionStatus,
      updatedAt: serverTimestamp(),
    };

    try {
      await updateDoc(doc(db, 'exams', examCode, 'sessions', sessionId), nextCounts);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, sessionPath);
    }
  }

  return {
    ...eventPayload,
    createdAt: null,
    localTime: Date.now(),
  };
}

export async function submitStudentSession(examCode: string, sessionId: string): Promise<void> {
  const path = `exams/${examCode}/sessions/${sessionId}`;
  try {
    await updateDoc(doc(db, 'exams', examCode, 'sessions', sessionId), {
      status: 'submitted',
      endedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function teacherUpdateSessionStatus(
  examCode: string,
  sessionId: string,
  status: 'in_progress' | 'locked' | 'terminated',
): Promise<void> {
  const path = `exams/${examCode}/sessions/${sessionId}`;
  try {
    if (status === 'terminated') {
      await updateDoc(doc(db, 'exams', examCode, 'sessions', sessionId), {
        status: 'terminated',
        endedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'exams', examCode, 'sessions', sessionId), {
        status,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function teacherDeleteSession(examCode: string, sessionId: string): Promise<void> {
  const path = `exams/${examCode}/sessions/${sessionId}`;
  try {
    const vSnap = await getDocs(
      query(
        collection(db, 'exams', examCode, 'sessions', sessionId, 'violations'),
        limit(100),
      ),
    );
    const batch = writeBatch(db);
    vSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'exams', examCode, 'sessions', sessionId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeStudentSession(
  examCode: string,
  sessionId: string,
  onData: (session: ExamSession | null) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = `exams/${examCode}/sessions/${sessionId}`;
  return onSnapshot(
    doc(db, 'exams', examCode, 'sessions', sessionId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as ExamSession) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    },
  );
}

export function subscribeExamSessions(
  examCode: string,
  teacherId: string,
  onData: (sessions: ExamSession[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = `exams/${examCode}/sessions`;
  const q = query(
    collection(db, 'exams', examCode, 'sessions'),
    where('teacherId', '==', teacherId),
    limit(100),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as ExamSession);
      list.sort((a, b) => {
        const aMs = a.updatedAt?.toMillis() ?? a.startedAt?.toMillis() ?? 0;
        const bMs = b.updatedAt?.toMillis() ?? b.startedAt?.toMillis() ?? 0;
        return bMs - aMs;
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    },
  );
}

export function subscribeSessionViolations(
  examCode: string,
  sessionId: string,
  onData: (events: ViolationEvent[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = `exams/${examCode}/sessions/${sessionId}/violations`;
  const q = query(
    collection(db, 'exams', examCode, 'sessions', sessionId, 'violations'),
    limit(100),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as ViolationEvent);
      list.sort((a, b) => {
        const aMs = a.createdAt?.toMillis() ?? 0;
        const bMs = b.createdAt?.toMillis() ?? 0;
        return bMs - aMs;
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    },
  );
}
