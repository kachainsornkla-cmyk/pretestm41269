import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  EyeOff,
  Lock,
  LogOut,
  Maximize2,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  getOrCreateStudentSession,
  recordStudentViolation,
  subscribeSessionViolations,
  subscribeStudentSession,
  submitStudentSession,
} from '../lib/examService';
import { playWarningTone } from '../lib/sound';
import {
  DEMO_FORM_SENTINEL,
  STATUS_LABELS,
  VIOLATION_LABELS,
  type ExamConfig,
  type ExamSession,
  type SessionStatus,
  type ViolationEvent,
  type ViolationType,
} from '../types/exam';
import { DemoExamForm } from './DemoExamForm';

interface SecureExamRoomProps {
  exam: ExamConfig;
  isDemoMode: boolean;
  studentUid: string;
  initialStudentName?: string;
  onExit: () => void;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatEventTime(ev: ViolationEvent): string {
  const ms = ev.createdAt ? ev.createdAt.toMillis() : ev.localTime ?? Date.now();
  return new Date(ms).toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function SecureExamRoom({
  exam,
  isDemoMode,
  studentUid,
  initialStudentName = '',
  onExit,
}: SecureExamRoomProps) {
  // Pre-exam registration state
  const [studentName, setStudentName] = useState(
    initialStudentName || (isDemoMode ? 'นักเรียนทดสอบ ระบบล็อกหน้าจอ' : ''),
  );
  const [studentCode, setStudentCode] = useState(isDemoMode ? '6700101' : '');
  const [classroom, setClassroom] = useState(isDemoMode ? 'ม.6/1' : '');
  const [agreedRules, setAgreedRules] = useState(isDemoMode);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  // Active exam state
  const [hasStarted, setHasStarted] = useState(false);
  const [session, setSession] = useState<ExamSession | null>(null);
  const [violations, setViolations] = useState<ViolationEvent[]>([]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenSupported, setFullscreenSupported] = useState(true);
  const [everEnteredFullscreen, setEverEnteredFullscreen] = useState(false);
  const [privacyCurtain, setPrivacyCurtain] = useState(false);
  const [curtainReason, setCurtainReason] = useState<string>('');
  const [activeAlert, setActiveAlert] = useState<{
    type: ViolationType;
    detail: string;
    count: number;
  } | null>(null);
  const [showLogDrawer, setShowLogDrawer] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(exam.durationMinutes * 60);

  // Refs for accurate event handlers without stale closures
  const sessionRef = useRef<ExamSession | null>(null);
  sessionRef.current = session;
  const lastViolationAtRef = useRef<number>(0);
  const awayStartRef = useRef<number | null>(null);
  const curtainTimerRef = useRef<number | null>(null);
  const everEnteredFullscreenRef = useRef<boolean>(false);
  everEnteredFullscreenRef.current = everEnteredFullscreen;
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const isTerminal =
    session?.status === 'submitted' || session?.status === 'terminated';
  const isLocked = session?.status === 'locked';
  const mustReenterFullscreen =
    hasStarted &&
    !isTerminal &&
    !isLocked &&
    exam.requireFullscreen &&
    everEnteredFullscreen &&
    !isFullscreen;

  const requestEnterFullscreen = useCallback(async (): Promise<boolean> => {
    try {
      const el = document.documentElement;
      if (document.fullscreenElement) {
        setIsFullscreen(true);
        setEverEnteredFullscreen(true);
        return true;
      }
      if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen();
        setIsFullscreen(true);
        setEverEnteredFullscreen(true);
        return true;
      }
      setFullscreenSupported(false);
      return false;
    } catch {
      // Sandboxed preview iframes or mobile Safari may reject requestFullscreen
      setFullscreenSupported(false);
      return false;
    }
  }, []);

  const exitFullscreenSafely = useCallback(() => {
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      void document.exitFullscreen().catch(() => {});
    }
  }, []);

  const triggerPrivacyCurtain = useCallback((reason: string, durationMs = 2600) => {
    setCurtainReason(reason);
    setPrivacyCurtain(true);
    if (curtainTimerRef.current) {
      window.clearTimeout(curtainTimerRef.current);
    }
    curtainTimerRef.current = window.setTimeout(() => {
      setPrivacyCurtain(false);
    }, durationMs);
  }, []);

  const logViolation = useCallback(
    async (type: ViolationType, detail: string, awaySeconds = 0) => {
      const current = sessionRef.current;
      if (!current || current.status !== 'in_progress') return;

      // Debounce rapid duplicate events within 1.2s
      const now = Date.now();
      if (now - lastViolationAtRef.current < 1200 && type !== 'SCREENSHOT_ATTEMPT') {
        return;
      }
      lastViolationAtRef.current = now;

      const nextViolationCount = current.violationCount + 1;
      const shouldLock = nextViolationCount >= exam.maxViolations;

      playWarningTone(shouldLock ? 'lock' : 'warn');
      setActiveAlert({
        type,
        detail,
        count: nextViolationCount,
      });

      const localEvent: ViolationEvent = {
        violationId: `local_${now}`,
        examCode: exam.examCode,
        sessionId: current.sessionId,
        studentUid: current.studentUid,
        type,
        detail,
        awaySeconds,
        createdAt: null,
        localTime: now,
      };

      const updatedSession: ExamSession = {
        ...current,
        violationCount: nextViolationCount,
        tabSwitchCount:
          current.tabSwitchCount +
          (type === 'TAB_SWITCH' || type === 'WINDOW_BLUR' ? 1 : 0),
        fullscreenExitCount:
          current.fullscreenExitCount +
          (type === 'EXIT_FULLSCREEN' || type === 'WINDOW_RESIZE' ? 1 : 0),
        screenshotAttemptCount:
          current.screenshotAttemptCount + (type === 'SCREENSHOT_ATTEMPT' ? 1 : 0),
        shortcutAttemptCount:
          current.shortcutAttemptCount +
          (type === 'SHORTCUT_BLOCKED' || type === 'DEVTOOLS_DETECTED' ? 1 : 0),
        totalAwaySeconds: current.totalAwaySeconds + awaySeconds,
        status: shouldLock ? 'locked' : 'in_progress',
      };

      // Optimistic local state update for zero-latency lock response
      sessionRef.current = updatedSession;
      setSession(updatedSession);
      if (isDemoMode) {
        setViolations((prev) => [localEvent, ...prev]);
        return;
      }

      try {
        await recordStudentViolation({
          examCode: exam.examCode,
          sessionId: current.sessionId,
          studentUid: current.studentUid,
          currentCounts: {
            violationCount: current.violationCount,
            tabSwitchCount: current.tabSwitchCount,
            fullscreenExitCount: current.fullscreenExitCount,
            screenshotAttemptCount: current.screenshotAttemptCount,
            shortcutAttemptCount: current.shortcutAttemptCount,
            totalAwaySeconds: current.totalAwaySeconds,
          },
          type,
          detail,
          awaySeconds,
          shouldLock,
          sessionStatus: current.status,
        });
      } catch (err) {
        console.error('Failed to persist violation:', err);
      }
    },
    [exam.examCode, exam.maxViolations, isDemoMode],
  );

  // Subscribe to Firestore session (for real-time teacher unlock / termination)
  useEffect(() => {
    if (!hasStarted || isDemoMode) return;
    const unsubSession = subscribeStudentSession(
      exam.examCode,
      studentUid,
      (remoteSession) => {
        if (remoteSession) {
          setSession(remoteSession);
        }
      },
    );
    const unsubViolations = subscribeSessionViolations(
      exam.examCode,
      studentUid,
      (events) => {
        setViolations(events);
      },
    );
    return () => {
      unsubSession();
      unsubViolations();
    };
  }, [exam.examCode, hasStarted, isDemoMode, studentUid]);

  // Countdown timer
  useEffect(() => {
    if (!hasStarted || isTerminal) return;
    const interval = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [hasStarted, isTerminal]);

  // Auto-submit when timer expires
  useEffect(() => {
    if (!hasStarted || isTerminal || remainingSeconds > 0) return;
    const finishOnTimeout = async () => {
      if (!isDemoMode && sessionRef.current) {
        try {
          await submitStudentSession(exam.examCode, sessionRef.current.sessionId);
        } catch (err) {
          console.error('Timeout submit error:', err);
        }
      } else {
        setSession((prev) => (prev ? { ...prev, status: 'submitted' } : prev));
      }
      exitFullscreenSafely();
    };
    void finishOnTimeout();
  }, [exam.examCode, exitFullscreenSafely, hasStarted, isDemoMode, isTerminal, remainingSeconds]);

  // Print-blocking body class
  useEffect(() => {
    if (!hasStarted || isTerminal) return;
    document.body.classList.add('exam-print-blocked');
    return () => {
      document.body.classList.remove('exam-print-blocked');
    };
  }, [hasStarted, isTerminal]);

  // Master Anti-Cheating Event Engine
  useEffect(() => {
    if (!hasStarted || isTerminal) return;

    const handleFullscreenChange = () => {
      const nowFull = Boolean(document.fullscreenElement);
      setIsFullscreen(nowFull);
      if (nowFull) {
        setEverEnteredFullscreen(true);
      } else if (
        exam.requireFullscreen &&
        everEnteredFullscreenRef.current &&
        sessionRef.current?.status === 'in_progress'
      ) {
        void logViolation(
          'EXIT_FULLSCREEN',
          'นักเรียนกดออกจากโหมดเต็มหน้าจอระหว่างทำข้อสอบ',
          0,
        );
      }
    };

    const handleVisibilityChange = () => {
      if (!exam.detectTabSwitch) return;
      if (document.hidden) {
        awayStartRef.current = Date.now();
        setCurtainReason('ตรวจพบการสลับแท็บเบราว์เซอร์ ระบบปิดบังหน้าจอข้อสอบชั่วคราว');
        setPrivacyCurtain(true);
      } else if (awayStartRef.current !== null) {
        const awaySecs = Math.max(1, Math.round((Date.now() - awayStartRef.current) / 1000));
        awayStartRef.current = null;
        setPrivacyCurtain(false);
        void logViolation(
          'TAB_SWITCH',
          `สลับแท็บหรือพับหน้าต่างเบราว์เซอร์ออกนอกหน้าสอบเป็นเวลา ${awaySecs} วินาที`,
          awaySecs,
        );
      }
    };

    const handleWindowBlur = () => {
      if (!exam.detectTabSwitch) return;
      // Delay slightly so document.activeElement updates when clicking inside the Google Form iframe
      window.setTimeout(() => {
        if (document.hidden) return; // Handled by visibilitychange
        const active = document.activeElement;
        if (active && active.tagName === 'IFRAME') {
          // Student clicked inside the Google Form iframe — NOT a violation
          return;
        }
        awayStartRef.current = Date.now();
        setCurtainReason('ตรวจพบการสลับหน้าต่างไปใช้งานโปรแกรมอื่น');
        setPrivacyCurtain(true);
        void logViolation(
          'WINDOW_BLUR',
          'หน้าต่างข้อสอบสูญเสียโฟกัส (สลับไปแอปพลิเคชันหรือหน้าต่างอื่น)',
          1,
        );
      }, 80);
    };

    const handleWindowFocus = () => {
      if (awayStartRef.current !== null && !document.hidden) {
        awayStartRef.current = null;
      }
      if (privacyCurtain) {
        window.setTimeout(() => setPrivacyCurtain(false), 600);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const isCtrlOrMeta = e.ctrlKey || e.metaKey;

      // 1. Screenshot key combinations
      if (exam.detectScreenshot) {
        const isPrintScreen = e.key === 'PrintScreen' || e.code === 'PrintScreen';
        const isMacScreenshot = e.metaKey && e.shiftKey && ['3', '4', '5'].includes(key);
        const isWinSnipping = e.metaKey && e.shiftKey && key === 's';
        if (isPrintScreen || isMacScreenshot || isWinSnipping) {
          e.preventDefault();
          e.stopPropagation();
          triggerPrivacyCurtain('ตรวจพบความพยายามจับภาพหน้าจอ! ระบบปิดบังเนื้อหาข้อสอบทันที');
          if (navigator.clipboard?.writeText) {
            void navigator.clipboard.writeText('').catch(() => {});
          }
          void logViolation(
            'SCREENSHOT_ATTEMPT',
            `ตรวจพบคีย์ลัดจับภาพหน้าจอ (${isPrintScreen ? 'PrintScreen' : isMacScreenshot ? 'Cmd+Shift+' + key : 'Win+Shift+S'})`,
            0,
          );
          return;
        }
      }

      // 2. Developer Tools & Restricted Shortcuts
      if (exam.blockShortcuts) {
        const isDevToolsKey =
          e.key === 'F12' ||
          (isCtrlOrMeta && e.shiftKey && ['i', 'j', 'c'].includes(key)) ||
          (isCtrlOrMeta && key === 'u');

        if (isDevToolsKey) {
          e.preventDefault();
          e.stopPropagation();
          void logViolation(
            'DEVTOOLS_DETECTED',
            `พยายามเปิดเครื่องมือนักพัฒนาหรือดูซอร์สโค้ด (${e.key})`,
            0,
          );
          return;
        }

        const isRestrictedCombo =
          isCtrlOrMeta && ['p', 's', 'c', 'x', 'a'].includes(key);
        if (isRestrictedCombo) {
          // Allow Ctrl+C/A inside demo textarea if student is typing, block outside
          const target = e.target as HTMLElement | null;
          const isInput =
            target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT');
          if (!isInput || key === 'p' || key === 's') {
            e.preventDefault();
            e.stopPropagation();
            void logViolation(
              'SHORTCUT_BLOCKED',
              `พยายามใช้คีย์ลัดต้องห้าม (${e.metaKey ? 'Cmd' : 'Ctrl'}+${key.toUpperCase()})`,
              0,
            );
          }
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (exam.detectScreenshot && (e.key === 'PrintScreen' || e.code === 'PrintScreen')) {
        e.preventDefault();
        triggerPrivacyCurtain('ตรวจพบการกดปุ่ม PrintScreen! ระบบปิดบังหน้าจอและล้างคลิปบอร์ด');
        if (navigator.clipboard?.writeText) {
          void navigator.clipboard.writeText('').catch(() => {});
        }
        void logViolation(
          'SCREENSHOT_ATTEMPT',
          'ตรวจพบการกดปุ่ม PrintScreen (จับภาพหน้าจอ)',
          0,
        );
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (!exam.blockShortcuts) return;
      e.preventDefault();
      void logViolation('SHORTCUT_BLOCKED', 'พยายามคลิกขวาบนหน้าจอข้อสอบ', 0);
    };

    const handleCopyCut = (e: ClipboardEvent) => {
      if (!exam.blockShortcuts) return;
      e.preventDefault();
      void logViolation('SHORTCUT_BLOCKED', 'พยายามคัดลอกข้อความจากหน้าจอข้อสอบ', 0);
    };

    const initialWidth = window.innerWidth;
    const handleResize = () => {
      if (!exam.blockShortcuts) return;
      if (document.fullscreenElement) return;
      const widthDrop = initialWidth - window.innerWidth;
      if (widthDrop > 260 && window.innerWidth < screen.availWidth * 0.72) {
        void logViolation(
          'WINDOW_RESIZE',
          'ตรวจพบการย่อหรือแบ่งครึ่งหน้าต่างเบราว์เซอร์ระหว่างทำข้อสอบ',
          0,
        );
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleCopyCut);
    document.addEventListener('cut', handleCopyCut);
    window.addEventListener('resize', handleResize);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp, true);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleCopyCut);
      document.removeEventListener('cut', handleCopyCut);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (curtainTimerRef.current) {
        window.clearTimeout(curtainTimerRef.current);
      }
    };
  }, [
    exam.blockShortcuts,
    exam.detectScreenshot,
    exam.detectTabSwitch,
    exam.requireFullscreen,
    hasStarted,
    isTerminal,
    logViolation,
    privacyCurtain,
    triggerPrivacyCurtain,
  ]);

  const handleStartExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setStartError(null);
    if (!studentName.trim() || !studentCode.trim()) {
      setStartError('กรุณากรอกชื่อ-นามสกุล และรหัสนักเรียนให้ครบถ้วน');
      return;
    }
    if (!agreedRules) {
      setStartError('กรุณายืนยันการรับทราบกติกาการคุมสอบก่อนเริ่มทำข้อสอบ');
      return;
    }

    setStarting(true);

    // Trigger Fullscreen immediately inside user gesture
    if (exam.requireFullscreen) {
      await requestEnterFullscreen();
    }

    try {
      if (isDemoMode) {
        const demoSession: ExamSession = {
          sessionId: studentUid,
          examCode: exam.examCode,
          teacherId: exam.teacherId,
          studentUid,
          studentName: studentName.trim(),
          studentCode: studentCode.trim(),
          classroom: classroom.trim(),
          status: 'in_progress',
          violationCount: 0,
          tabSwitchCount: 0,
          fullscreenExitCount: 0,
          screenshotAttemptCount: 0,
          shortcutAttemptCount: 0,
          totalAwaySeconds: 0,
          startedAt: null,
          updatedAt: null,
        };
        setSession(demoSession);
        setRemainingSeconds(exam.durationMinutes * 60);
        setHasStarted(true);
      } else {
        const created = await getOrCreateStudentSession(
          exam,
          studentUid,
          studentName.trim(),
          studentCode.trim(),
          classroom.trim(),
        );
        setSession(created);
        // Resume remaining time based on startedAt if re-entering
        if (created.startedAt) {
          const elapsedSec = Math.floor(
            (Date.now() - created.startedAt.toMillis()) / 1000,
          );
          setRemainingSeconds(Math.max(0, exam.durationMinutes * 60 - elapsedSec));
        } else {
          setRemainingSeconds(exam.durationMinutes * 60);
        }
        setHasStarted(true);
      }
    } catch (err) {
      exitFullscreenSafely();
      const msg = err instanceof Error ? err.message : 'ไม่สามารถเริ่มรอบการสอบได้';
      setStartError(
        msg.includes('permission') || msg.includes('PERMISSION_DENIED')
          ? 'ห้องสอบนี้อาจถูกปิดรับคำตอบแล้ว หรือบัญชีของคุณไม่ได้รับอนุญาต'
          : msg,
      );
    } finally {
      setStarting(false);
    }
  };

  const handleConfirmSubmit = async () => {
    setSubmitting(true);
    try {
      if (!isDemoMode && session) {
        await submitStudentSession(exam.examCode, session.sessionId);
      } else {
        setSession((prev) => (prev ? { ...prev, status: 'submitted' } : prev));
      }
      setShowSubmitModal(false);
      exitFullscreenSafely();
    } catch (err) {
      console.error('Submit failed:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoUnlock = () => {
    if (!isDemoMode) return;
    setSession((prev) => (prev ? { ...prev, status: 'in_progress' } : prev));
    if (exam.requireFullscreen) {
      void requestEnterFullscreen();
    }
  };

  // Watermark tiles memoized for smooth rendering
  const watermarkItems = useMemo(() => {
    const label = `${session?.studentName ?? studentName} · ${session?.studentCode ?? studentCode} · ${exam.examCode}`;
    return Array.from({ length: 12 }, (_, idx) => ({ id: idx, label }));
  }, [exam.examCode, session?.studentCode, session?.studentName, studentCode, studentName]);

  // 1. PRE-EXAM BRIEFING & REGISTRATION VIEW
  if (!hasStarted) {
    return (
      <div className="min-h-screen bg-slate-50 py-10 px-4 sm:px-6">
        <div className="max-w-3xl mx-auto">
          <div className="mb-6 flex items-center justify-between">
            <button
              type="button"
              onClick={onExit}
              className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
            >
              ← กลับหน้าหลัก
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
              <span>รหัสห้องสอบ {exam.examCode}</span>
              {isDemoMode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-blue-700 font-sans font-medium">โหมดทดลองระบบ</span>
                </>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-6 sm:p-8 border-b border-slate-200">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mb-2">
                <span>{exam.subject || 'แบบทดสอบออนไลน์'}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">เวลาสอบ {exam.durationMinutes} นาที</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  ล็อกอัตโนมัติเมื่อฝ่าฝืนครบ {exam.maxViolations} ครั้ง
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
                {exam.title}
              </h1>
              {exam.description && (
                <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                  {exam.description}
                </p>
              )}
            </div>

            <div className="p-6 sm:p-8 bg-slate-50/70 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900 mb-3">
                มาตรการควบคุมความปลอดภัยที่เปิดใช้งานในห้องสอบนี้
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-slate-700">
                {exam.requireFullscreen && (
                  <div className="flex items-start gap-2.5">
                    <Maximize2 className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
                    <span>บังคับทำข้อสอบแบบเต็มหน้าจอ (Full Screen) ห้ามกด Esc</span>
                  </div>
                )}
                {exam.detectTabSwitch && (
                  <div className="flex items-start gap-2.5">
                    <EyeOff className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
                    <span>จับตาดูการสลับแท็บเบราว์เซอร์และสลับหน้าต่างโปรแกรมอื่น</span>
                  </div>
                )}
                {exam.detectScreenshot && (
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
                    <span>ตรวจจับคีย์ลัดจับภาพหน้าจอพร้อมม่านดำปิดบังข้อสอบทันที</span>
                  </div>
                )}
                {exam.blockShortcuts && (
                  <div className="flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
                    <span>บล็อกคลิกขวา คัดลอก พิมพ์หน้าเว็บ และเครื่องมือนักพัฒนา</span>
                  </div>
                )}
              </div>
            </div>

            <form onSubmit={handleStartExam} className="p-6 sm:p-8 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="student-name"
                    className="block text-sm font-medium text-slate-800 mb-1.5"
                  >
                    ชื่อ - นามสกุลผู้เข้าสอบ
                  </label>
                  <input
                    id="student-name"
                    type="text"
                    required
                    maxLength={120}
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="เช่น เด็กชายธนกร ใจดี"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="student-code"
                    className="block text-sm font-medium text-slate-800 mb-1.5"
                  >
                    รหัสนักเรียน / รหัสนักศึกษา
                  </label>
                  <input
                    id="student-code"
                    type="text"
                    required
                    maxLength={40}
                    value={studentCode}
                    onChange={(e) => setStudentCode(e.target.value)}
                    placeholder="เช่น 6601042"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="student-classroom"
                    className="block text-sm font-medium text-slate-800 mb-1.5"
                  >
                    ชั้น / ห้องเรียน (ไม่บังคับ)
                  </label>
                  <input
                    id="student-classroom"
                    type="text"
                    maxLength={40}
                    value={classroom}
                    onChange={(e) => setClassroom(e.target.value)}
                    placeholder="เช่น ม.5/2"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>
              </div>

              <label className="flex items-start gap-3 p-4 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreedRules}
                  onChange={(e) => setAgreedRules(e.target.checked)}
                  className="mt-1 accent-blue-700 w-4 h-4"
                />
                <span className="text-sm text-slate-700 leading-relaxed">
                  ข้าพเจ้ารับทราบว่าระบบจะเข้าสู่โหมดเต็มหน้าจอและบันทึกพฤติกรรมการสลับแท็บ การออกจากหน้าจอ หรือการจับภาพหน้าจอส่งให้ผู้สอนตรวจสอบ และจะไม่กระทำการทุจริตระหว่างสอบ
                </span>
              </label>

              {startError && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{startError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <p className="text-xs text-slate-500">
                  กรุณาปิดโปรแกรมแจ้งเตือนหรือแอปป๊อปอัปอื่น ๆ ก่อนกดเริ่มสอบ
                </p>
                <button
                  type="submit"
                  disabled={starting}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Maximize2 className="w-4 h-4" />
                  {starting ? 'กำลังเตรียมห้องสอบ...' : 'เข้าสู่โหมดเต็มหน้าจอและเริ่มทำข้อสอบ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // 2. SUBMITTED OR TERMINATED COMPLETION VIEW
  if (isTerminal && session) {
    const isTerminated = session.status === 'terminated';
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-xl w-full bg-white border border-slate-200 rounded-xl p-8">
          <div
            className={`flex items-center gap-3 mb-4 ${
              isTerminated ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {isTerminated ? (
              <ShieldAlert className="w-7 h-7 shrink-0" />
            ) : (
              <CheckCircle2 className="w-7 h-7 shrink-0" />
            )}
            <h1 className="text-2xl font-bold text-slate-900">
              {isTerminated ? 'การสอบถูกยุติโดยครูผู้คุมสอบ' : 'บันทึกการส่งข้อสอบเรียบร้อยแล้ว'}
            </h1>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            {isTerminated
              ? 'ครูผู้คุมสอบได้สั่งยุติรอบการสอบของคุณแล้ว หากมีข้อสงสัยกรุณาติดต่อผู้สอนโดยตรง'
              : 'คุณได้ออกจากโหมดล็อกหน้าจอสอบอย่างสมบูรณ์แล้ว ระบบได้บันทึกสรุปประวัติการทำข้อสอบส่งให้ครูผู้สอนเรียบร้อย'}
          </p>

          <div className="border-t border-b border-slate-200 py-4 mb-6 grid grid-cols-2 gap-4 text-sm">
            <div>
              <div className="text-xs text-slate-500">ผู้เข้าสอบ</div>
              <div className="font-medium text-slate-900 mt-0.5">{session.studentName}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">รหัสนักเรียน</div>
              <div className="font-mono tabular-nums text-slate-900 mt-0.5">
                {session.studentCode}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">สถานะรอบสอบ</div>
              <div className="font-medium text-slate-900 mt-0.5">
                {STATUS_LABELS[session.status]}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">ประวัติการฝ่าฝืนรวม</div>
              <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                {session.violationCount} ครั้ง (ออกนอกจอ {session.totalAwaySeconds} วินาที)
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              exitFullscreenSafely();
              onExit();
            }}
            className="w-full py-2.5 px-4 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
          >
            กลับสู่หน้าหลัก
          </button>
        </div>
      </div>
    );
  }

  // 3. ACTIVE FULLSCREEN SECURE EXAM WRAPPER
  const currentViolations = session?.violationCount ?? 0;
  const isDangerTime = remainingSeconds <= 60;
  const isWarnTime = remainingSeconds <= 300 && !isDangerTime;
  const isDemoForm = exam.formUrl === DEMO_FORM_SENTINEL;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-slate-100 exam-no-select exam-no-print">
      {/* Slim Proctoring Control Header */}
      <header className="h-14 shrink-0 bg-slate-900 border-b border-slate-800 px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white truncate">
              {exam.title}
            </div>
            <div className="text-xs text-slate-400 truncate">
              {session?.studentName} · <span className="font-mono tabular-nums">{session?.studentCode}</span>
              {isDemoMode ? ' · โหมดทดลอง' : ''}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-5 shrink-0">
          {/* Countdown */}
          <div
            className={`flex items-center gap-1.5 font-mono text-sm font-semibold tabular-nums ${
              isDangerTime
                ? 'text-red-400'
                : isWarnTime
                  ? 'text-amber-300'
                  : 'text-slate-100'
            }`}
          >
            <Clock className="w-4 h-4 shrink-0" />
            <span>{formatClock(remainingSeconds)}</span>
          </div>

          {/* Violation counter */}
          <button
            type="button"
            onClick={() => setShowLogDrawer((v) => !v)}
            className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              currentViolations > 0
                ? 'bg-red-950/70 border-red-700 text-red-200 hover:bg-red-900/70'
                : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="font-mono tabular-nums">
              เตือน {currentViolations}/{exam.maxViolations}
            </span>
          </button>

          {/* Re-enter fullscreen helper if browser blocked initial fullscreen */}
          {exam.requireFullscreen && !isFullscreen && !mustReenterFullscreen && (
            <button
              type="button"
              onClick={() => void requestEnterFullscreen()}
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              เต็มหน้าจอ
            </button>
          )}

          {/* Submit button */}
          <button
            type="button"
            onClick={() => setShowSubmitModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-600 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            ยืนยันส่งข้อสอบและออก
          </button>
        </div>
      </header>

      {/* Non-intrusive notice if container blocked automatic Fullscreen API */}
      {!fullscreenSupported && exam.requireFullscreen && !isFullscreen && (
        <div className="bg-amber-950/90 border-b border-amber-800 px-4 py-2 text-xs text-amber-100 flex items-center justify-between gap-4">
          <span>
            เบราว์เซอร์หรือหน้าต่างนี้จำกัดสิทธิ์ Fullscreen อัตโนมัติ แต่ระบบตรวจจับการสลับแท็บ จับภาพหน้าจอ และล็อกหน้าจอยังทำงานเต็มรูปแบบ
          </span>
          <button
            type="button"
            onClick={() => void requestEnterFullscreen()}
            className="underline font-medium whitespace-nowrap shrink-0"
          >
            ลองเปิดเต็มหน้าจออีกครั้ง
          </button>
        </div>
      )}

      {/* Active violation banner */}
      {activeAlert && !isLocked && !mustReenterFullscreen && (
        <div className="bg-red-900 border-b border-red-700 px-4 py-2.5 flex items-center justify-between gap-4 text-sm text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldAlert className="w-4 h-4 text-red-200 shrink-0" />
            <span className="truncate">
              <strong>แจ้งเตือนครั้งที่ {activeAlert.count}/{exam.maxViolations}:</strong>{' '}
              {VIOLATION_LABELS[activeAlert.type]} — {activeAlert.detail}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveAlert(null)}
            className="p-1 text-red-200 hover:text-white shrink-0"
            aria-label="ปิดแถบแจ้งเตือน"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Google Form Viewport */}
      <main className="relative flex-1 bg-slate-100 overflow-hidden">
        {!isLocked && !mustReenterFullscreen && !privacyCurtain ? (
          isDemoForm ? (
            <DemoExamForm
              title={exam.title}
              studentName={session?.studentName ?? studentName}
              studentCode={session?.studentCode ?? studentCode}
            />
          ) : (
            <iframe
              ref={iframeRef}
              src={exam.formUrl}
              title={exam.title}
              className="w-full h-full border-0 bg-white"
              sandbox="allow-forms allow-scripts allow-same-origin allow-popups"
              referrerPolicy="no-referrer-when-downgrade"
            />
          )
        ) : (
          <div className="w-full h-full bg-slate-950" />
        )}

        {/* Anti-Leak Student Identity Watermark Overlay (Functional Deterrent) */}
        {exam.showWatermark && !isLocked && !privacyCurtain && !mustReenterFullscreen && (
          <div
            aria-hidden="true"
            className="pointer-events-none select-none fixed inset-0 top-14 z-20 overflow-hidden grid grid-cols-3 grid-rows-4 gap-8 p-10 opacity-[0.06]"
          >
            {watermarkItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-center -rotate-24 text-slate-900 font-mono text-xs font-semibold whitespace-nowrap"
              >
                {item.label}
              </div>
            ))}
          </div>
        )}

        {/* Privacy Blackout Curtain (Screenshot / Tab Switch Protection) */}
        {privacyCurtain && !isLocked && (
          <div className="absolute inset-0 z-40 bg-slate-950 flex flex-col items-center justify-center p-8 text-center">
            <EyeOff className="w-14 h-14 text-red-400 mb-4" />
            <h2 className="text-2xl font-bold text-white mb-2">
              ปิดบังเนื้อหาข้อสอบเพื่อความปลอดภัย
            </h2>
            <p className="text-sm text-slate-300 max-w-md leading-relaxed">
              {curtainReason || 'ตรวจพบพฤติกรรมเสี่ยงต่อการจับภาพหน้าจอหรือสลับออกนอกหน้าต่างสอบ'}
            </p>
          </div>
        )}

        {/* Fullscreen Exit Interrupt Overlay */}
        {mustReenterFullscreen && (
          <div className="absolute inset-0 z-40 bg-slate-950/98 flex items-center justify-center p-6">
            <div className="max-w-md w-full bg-slate-900 border border-slate-700 rounded-xl p-8 text-center">
              <Maximize2 className="w-12 h-12 text-amber-400 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-white mb-2">
                ตรวจพบการออกจากโหมดเต็มหน้าจอ
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed mb-6">
                ระบบได้บันทึกการฝ่าฝืนครั้งที่{' '}
                <span className="font-mono font-semibold text-amber-300">
                  {currentViolations}/{exam.maxViolations}
                </span>{' '}
                แล้ว กรุณากลับเข้าสู่โหมดเต็มหน้าจอเพื่อทำข้อสอบต่อ
              </p>
              <button
                type="button"
                onClick={() => void requestEnterFullscreen()}
                className="w-full py-3 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-600 rounded-lg transition-colors"
              >
                กลับเข้าสู่โหมดเต็มหน้าจอ
              </button>
            </div>
          </div>
        )}

        {/* Hard Screen Lock Overlay (Max Violations Reached or Teacher Locked) */}
        {isLocked && (
          <div className="absolute inset-0 z-50 bg-slate-950 flex items-center justify-center p-6 overflow-y-auto">
            <div className="max-w-lg w-full bg-slate-900 border border-red-800 rounded-xl p-8">
              <div className="flex items-center gap-3 text-red-400 mb-4">
                <Lock className="w-7 h-7 shrink-0" />
                <h2 className="text-2xl font-bold text-white">
                  หน้าจอข้อสอบถูกล็อกอัตโนมัติ
                </h2>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed mb-6">
                ตรวจพบพฤติกรรมฝ่าฝืนกติกาครบ{' '}
                <span className="font-mono font-semibold text-red-300">
                  {currentViolations} ครั้ง
                </span>{' '}
                ระบบได้ปิดบังแบบทดสอบและแจ้งไปยังแดชบอร์ดครูผู้คุมสอบแบบเรียลไทม์แล้ว
                กรุณาแจ้งครูผู้คุมสอบเพื่อตรวจสอบและกดปลดล็อกให้คุณทำข้อสอบต่อ
              </p>

              <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 mb-6 max-h-48 overflow-y-auto">
                <div className="text-xs font-medium text-slate-400 mb-2">
                  บันทึกเหตุการณ์ล่าสุด ({violations.length} รายการ)
                </div>
                {violations.length === 0 ? (
                  <p className="text-xs text-slate-500">ล็อกโดยคำสั่งครูผู้คุมสอบ</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {violations.slice(0, 8).map((v) => (
                      <li
                        key={v.violationId}
                        className="flex items-start justify-between gap-3 text-slate-300 border-b border-slate-800/80 pb-2 last:border-0 last:pb-0"
                      >
                        <span>
                          <strong className="text-red-300">{VIOLATION_LABELS[v.type]}</strong>
                          <span className="block text-slate-400 mt-0.5">{v.detail}</span>
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 shrink-0">
                          {formatEventTime(v)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                {isDemoMode ? (
                  <button
                    type="button"
                    onClick={handleDemoUnlock}
                    className="flex-1 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-600 rounded-lg transition-colors"
                  >
                    จำลองการปลดล็อก (โหมดทดลอง)
                  </button>
                ) : (
                  <div className="flex-1 py-2.5 px-4 text-xs text-center text-slate-300 bg-slate-800 rounded-lg border border-slate-700">
                    รอครูผู้คุมสอบปลดล็อกจากแดชบอร์ด (อัปเดตอัตโนมัติ)
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(true)}
                  className="py-2.5 px-4 text-sm font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  สิ้นสุดและส่งข้อสอบ
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Violation Log Side Drawer */}
        {showLogDrawer && !isLocked && (
          <div className="absolute top-0 right-0 bottom-0 z-30 w-full max-w-sm bg-slate-900 border-l border-slate-800 flex flex-col">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">
                บันทึกการแจ้งเตือนของคุณ ({violations.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowLogDrawer(false)}
                className="p-1 text-slate-400 hover:text-white"
                aria-label="ปิดหน้าต่างบันทึก"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {violations.length === 0 ? (
                <div className="text-center py-10 text-sm text-slate-400">
                  <ShieldCheck className="w-8 h-8 text-emerald-400 mx-auto mb-2" />
                  ไม่พบพฤติกรรมผิดปกติ
                </div>
              ) : (
                violations.map((ev) => (
                  <div
                    key={ev.violationId}
                    className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-semibold text-red-300">
                        {VIOLATION_LABELS[ev.type]}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {formatEventTime(ev)}
                      </span>
                    </div>
                    <p className="text-slate-300 leading-relaxed">{ev.detail}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </main>

      {/* Confirm Submit Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white text-slate-900 rounded-xl border border-slate-200 p-6">
            <h3 className="text-lg font-bold text-slate-900 mb-2">
              ยืนยันการส่งข้อสอบและออกจากห้องสอบ?
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed mb-5">
              กรุณาตรวจสอบให้แน่ใจว่าคุณได้กดปุ่ม{' '}
              <strong className="text-slate-900">“ส่ง (Submit)”</strong>{' '}
              ภายในแบบฟอร์ม Google Form เรียบร้อยแล้วก่อนปิดห้องสอบ เพราะเมื่อยืนยันแล้วจะไม่สามารถกลับเข้ามาทำต่อได้
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
              >
                กลับไปทำข้อสอบต่อ
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmSubmit()}
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors"
              >
                {submitting ? 'กำลังบันทึก...' : 'ยืนยันส่งข้อสอบ'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
