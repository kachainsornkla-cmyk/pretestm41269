import React, { useState } from 'react';
import { LogOut } from 'lucide-react';
import { LandingPortal } from './components/LandingPortal';
import { SecureExamRoom } from './components/SecureExamRoom';
import { TeacherDashboard } from './components/TeacherDashboard';
import { useAuth } from './context/AuthContext';
import { sanitizeExamCode } from './lib/validation';
import { DEMO_FORM_SENTINEL, type ExamConfig } from './types/exam';

type AppView = 'landing' | 'teacher' | 'exam';

export default function App() {
  const { user, authReady, signingIn, authError, loginWithGoogle, logout } = useAuth();
  const [view, setView] = useState<AppView>('landing');
  const [activeExam, setActiveExam] = useState<ExamConfig | null>(null);
  const [activeExamIsDemo, setActiveExamIsDemo] = useState(false);
  const [initialCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const codeParam = params.get('code') || params.get('exam');
    return codeParam ? sanitizeExamCode(codeParam) : '';
  });

  const handleOpenTeacherDashboard = async () => {
    if (user) {
      setView('teacher');
      return;
    }
    const loggedIn = await loginWithGoogle();
    if (loggedIn) {
      setView('teacher');
    }
  };

  const handleLaunchQuickDemo = (demoExam?: ExamConfig) => {
    const examToRun: ExamConfig = demoExam ?? {
      examCode: 'DEMO01',
      title: 'แบบทดสอบทดลองระบบป้องกันการโกง ExamLock',
      subject: 'โหมดทดลองระบบ',
      description:
        'ทดลองการทำงานของระบบบังคับเต็มหน้าจอ จับสลับแท็บ ม่านดำกันแคปหน้าจอ และล็อกหน้าจออัตโนมัติ',
      formUrl: DEMO_FORM_SENTINEL,
      teacherId: 'demo_teacher',
      teacherName: 'ระบบทดลอง',
      durationMinutes: 30,
      maxViolations: 3,
      isActive: true,
      requireFullscreen: true,
      detectTabSwitch: true,
      detectScreenshot: true,
      blockShortcuts: true,
      showWatermark: true,
    };
    setActiveExam(examToRun);
    setActiveExamIsDemo(true);
    setView('exam');
  };

  const handleEnterLiveExam = (exam: ExamConfig) => {
    setActiveExam(exam);
    setActiveExamIsDemo(false);
    setView('exam');
  };

  // Fullscreen Secure Exam Mode takes over the entire viewport without site chrome
  if (view === 'exam' && activeExam) {
    return (
      <SecureExamRoom
        exam={activeExam}
        isDemoMode={activeExamIsDemo}
        studentUid={user?.uid ?? 'demo_student'}
        initialStudentName={user?.displayName ?? ''}
        onExit={() => {
          setActiveExam(null);
          setView(user && activeExamIsDemo && activeExam.examCode !== 'DEMO01' ? 'teacher' : 'landing');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setView('landing')}
            className="font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hover:text-blue-700 transition-colors"
          >
            ExamLock
          </button>

          {/* Zone 2: 4 concise single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setView('landing')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                view === 'landing' ? 'text-slate-900 underline underline-offset-8 decoration-blue-700 decoration-2' : ''
              }`}
            >
              เข้าห้องสอบ
            </button>
            <a
              href="#protections"
              onClick={() => setView('landing')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              ระบบป้องกัน
            </a>
            <button
              type="button"
              onClick={() => void handleOpenTeacherDashboard()}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                view === 'teacher' ? 'text-slate-900 underline underline-offset-8 decoration-blue-700 decoration-2' : ''
              }`}
            >
              แดชบอร์ดผู้สอน
            </button>
            <button
              type="button"
              onClick={() => handleLaunchQuickDemo()}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              ทดลองล็อกหน้าจอ
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            {!authReady ? (
              <div className="h-9 w-28 bg-slate-100 rounded-lg animate-pulse" />
            ) : user ? (
              view === 'teacher' ? (
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    setView('landing');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  ออกจากระบบ
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setView('teacher')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  แดชบอร์ดผู้สอน
                </button>
              )
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void handleOpenTeacherDashboard()}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {signingIn ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบครูผู้สอน'}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {view === 'teacher' && user ? (
          <TeacherDashboard
            teacherId={user.uid}
            teacherName={user.displayName || user.email || 'ผู้สอน'}
            onPreviewExam={(exam) => {
              setActiveExam(exam);
              setActiveExamIsDemo(true);
              setView('exam');
            }}
          />
        ) : (
          <LandingPortal
            initialCode={initialCode}
            isSignedIn={Boolean(user)}
            userName={user?.displayName || user?.email || ''}
            signingIn={signingIn}
            authError={authError}
            onLogin={async () => {
              const logged = await loginWithGoogle();
              return Boolean(logged);
            }}
            onEnterExam={handleEnterLiveExam}
            onLaunchQuickDemo={handleLaunchQuickDemo}
            onOpenTeacherDashboard={() => void handleOpenTeacherDashboard()}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span>ExamLock · ระบบห้องสอบปลอดภัยครอบ Google Form</span>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setView('landing')}
              className="hover:text-slate-900 transition-colors"
            >
              เข้าห้องสอบ
            </button>
            <button
              type="button"
              onClick={() => void handleOpenTeacherDashboard()}
              className="hover:text-slate-900 transition-colors"
            >
              สำหรับผู้สอน
            </button>
            <button
              type="button"
              onClick={() => handleLaunchQuickDemo()}
              className="hover:text-slate-900 transition-colors"
            >
              ทดลองระบบล็อกหน้าจอ
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
