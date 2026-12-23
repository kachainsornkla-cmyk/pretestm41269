import type { Timestamp } from 'firebase/firestore';

export type SessionStatus = 'in_progress' | 'locked' | 'submitted' | 'terminated';

export type ViolationType =
  | 'TAB_SWITCH'
  | 'WINDOW_BLUR'
  | 'EXIT_FULLSCREEN'
  | 'SCREENSHOT_ATTEMPT'
  | 'DEVTOOLS_DETECTED'
  | 'SHORTCUT_BLOCKED'
  | 'WINDOW_RESIZE';

export interface ExamConfig {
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
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ExamSession {
  sessionId: string;
  examCode: string;
  teacherId: string;
  studentUid: string;
  studentName: string;
  studentCode: string;
  classroom: string;
  status: SessionStatus;
  violationCount: number;
  tabSwitchCount: number;
  fullscreenExitCount: number;
  screenshotAttemptCount: number;
  shortcutAttemptCount: number;
  totalAwaySeconds: number;
  startedAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  endedAt?: Timestamp | null;
}

export interface ViolationEvent {
  violationId: string;
  examCode: string;
  sessionId: string;
  studentUid: string;
  type: ViolationType;
  detail: string;
  awaySeconds: number;
  createdAt?: Timestamp | null;
  localTime?: number;
}

export const DEMO_FORM_SENTINEL = '__DEMO_FORM__';

export const VIOLATION_LABELS: Record<ViolationType, string> = {
  TAB_SWITCH: 'สลับแท็บเบราว์เซอร์',
  WINDOW_BLUR: 'สลับหน้าต่าง / ออกจากโฟกัส',
  EXIT_FULLSCREEN: 'ออกจากโหมดเต็มหน้าจอ',
  SCREENSHOT_ATTEMPT: 'พยายามจับภาพหน้าจอ',
  DEVTOOLS_DETECTED: 'เปิดเครื่องมือนักพัฒนา (DevTools)',
  SHORTCUT_BLOCKED: 'กดคีย์ลัดต้องห้าม / คัดลอก / พิมพ์',
  WINDOW_RESIZE: 'ย่อหรือแบ่งหน้าจอระหว่างสอบ',
};

export const STATUS_LABELS: Record<SessionStatus, string> = {
  in_progress: 'กำลังทำข้อสอบ',
  locked: 'ถูกล็อกหน้าจอ',
  submitted: 'ส่งข้อสอบแล้ว',
  terminated: 'ยุติการสอบโดยผู้สอน',
};
