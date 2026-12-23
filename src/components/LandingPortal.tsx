import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  EyeOff,
  Lock,
  Maximize2,
  Play,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { getExamByCode } from '../lib/examService';
import { normalizeGoogleFormUrl } from '../lib/formUrl';
import { sanitizeExamCode, SCHEMA_LIMITS } from '../lib/validation';
import { DEMO_FORM_SENTINEL, type ExamConfig } from '../types/exam';

interface LandingPortalProps {
  initialCode?: string;
  isSignedIn: boolean;
  userName: string;
  signingIn: boolean;
  authError: string | null;
  onLogin: () => Promise<boolean>;
  onEnterExam: (exam: ExamConfig) => void;
  onLaunchQuickDemo: (exam: ExamConfig) => void;
  onOpenTeacherDashboard: () => void;
}

const HERO_IMAGE_PATH = '/src/assets/images/hero_exam_hall_1798006177425.jpg';

export function LandingPortal({
  initialCode = '',
  isSignedIn,
  userName,
  signingIn,
  authError,
  onLogin,
  onEnterExam,
  onLaunchQuickDemo,
  onOpenTeacherDashboard,
}: LandingPortalProps) {
  const [entryMode, setEntryMode] = useState<'student' | 'quick_demo'>('student');
  const [examCode, setExamCode] = useState(sanitizeExamCode(initialCode));
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  // Quick Demo state
  const [demoUrl, setDemoUrl] = useState('');
  const [demoMaxViolations, setDemoMaxViolations] = useState(3);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const handleStudentJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);

    const cleanCode = sanitizeExamCode(examCode);
    if (cleanCode.length < SCHEMA_LIMITS.EXAM_CODE_MIN) {
      setJoinError('กรุณากรอกรหัสห้องสอบอย่างน้อย 4 ตัวอักษร (เช่น MTH101)');
      return;
    }

    setJoining(true);
    try {
      let signedInNow = isSignedIn;
      if (!signedInNow) {
        signedInNow = await onLogin();
      }
      if (!signedInNow) {
        setJoining(false);
        return;
      }

      const found = await getExamByCode(cleanCode);
      if (!found) {
        setJoinError(`ไม่พบห้องสอบรหัส "${cleanCode}" กรุณาตรวจสอบรหัสจากครูผู้สอนอีกครั้ง`);
        return;
      }
      if (!found.isActive) {
        setJoinError(`ห้องสอบ "${found.title}" ปิดรับการเข้าสอบอยู่ในขณะนี้`);
        return;
      }
      onEnterExam(found);
    } catch (err) {
      setJoinError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถค้นหาห้องสอบได้ กรุณาลองใหม่อีกครั้ง',
      );
    } finally {
      setJoining(false);
    }
  };

  const handleStartQuickDemo = (e: React.FormEvent) => {
    e.preventDefault();
    setDemoError(null);

    const parsed = normalizeGoogleFormUrl(demoUrl);
    if (!parsed.ok) {
      setDemoError(parsed.error ?? 'รูปแบบลิงก์ไม่ถูกต้อง');
      return;
    }

    const demoExam: ExamConfig = {
      examCode: 'DEMO01',
      title: parsed.isDemo
        ? 'แบบทดสอบทดลองระบบป้องกันการโกง ExamLock'
        : 'ทดสอบครอบลิงก์ Google Form แบบเต็มหน้าจอ',
      subject: 'โหมดทดลองระบบ',
      description:
        'ทดสอบการทำงานจริงของระบบบังคับเต็มหน้าจอ การจับสลับแท็บ ม่านดำป้องกันการแคปหน้าจอ และการล็อกหน้าจออัตโนมัติ',
      formUrl: parsed.isDemo ? DEMO_FORM_SENTINEL : parsed.embedUrl,
      teacherId: 'demo_teacher',
      teacherName: 'ระบบทดลอง',
      durationMinutes: 30,
      maxViolations: demoMaxViolations,
      isActive: true,
      requireFullscreen: true,
      detectTabSwitch: true,
      detectScreenshot: true,
      blockShortcuts: true,
      showWatermark: true,
    };
    onLaunchQuickDemo(demoExam);
  };

  return (
    <div className="bg-slate-50">
      {/* Hero Split Section */}
      <section
        id="enter-exam"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 lg:pt-14 lg:pb-16"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Left Focal Column */}
          <div className="lg:col-span-6 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-blue-700 mb-3">
                ระบบห้องสอบออนไลน์สำหรับ Google Form
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold text-slate-900 tracking-tight leading-[1.18] text-balance">
                ครอบ Google Form เต็มหน้าจอ พร้อมระบบป้องกันการโกงแบบเรียลไทม์
              </h1>
              <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
                บังคับทำข้อสอบในโหมด Full Screen ตรวจจับการสลับแท็บและหน้าต่าง ดักจับคีย์ลัดแคปหน้าจอด้วยม่านดำปิดบังข้อสอบ และส่งรายงานให้ครูคุมสอบสั่งปลดล็อกได้ทันที
              </p>
            </div>

            {/* Interactive Entry Card */}
            <div className="mt-8 bg-white border border-slate-200 rounded-xl p-6">
              {/* Segmented Control */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-5">
                <button
                  type="button"
                  onClick={() => setEntryMode('student')}
                  className={`py-2 px-3 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                    entryMode === 'student'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  นักเรียนเข้าห้องสอบ
                </button>
                <button
                  type="button"
                  onClick={() => setEntryMode('quick_demo')}
                  className={`py-2 px-3 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                    entryMode === 'quick_demo'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ทดลองล็อกหน้าจอทันที
                </button>
              </div>

              {entryMode === 'student' ? (
                <form onSubmit={handleStudentJoin} className="space-y-4">
                  <div>
                    <label
                      htmlFor="portal-exam-code"
                      className="block text-sm font-medium text-slate-800 mb-1.5"
                    >
                      กรอกรหัสเข้าห้องสอบจากครูผู้สอน
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        id="portal-exam-code"
                        type="text"
                        required
                        maxLength={SCHEMA_LIMITS.EXAM_CODE_MAX}
                        value={examCode}
                        onChange={(e) => setExamCode(sanitizeExamCode(e.target.value))}
                        placeholder="เช่น MTH204"
                        className="flex-1 rounded-lg border border-slate-300 px-4 py-2.5 text-base font-mono uppercase tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                      />
                      <button
                        type="submit"
                        disabled={joining || signingIn}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>{joining ? 'กำลังค้นหา...' : 'เข้าห้องสอบ'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-500">
                    {isSignedIn
                      ? `เข้าสู่ระบบแล้วในชื่อ ${userName} · กรอกรหัสห้องสอบเพื่อเริ่มทำแบบทดสอบ`
                      : 'นักเรียนใช้บัญชี Google ของโรงเรียนหรือ Gmail เพื่อยืนยันตัวตนก่อนเข้าห้องสอบ'}
                  </p>

                  {(joinError || authError) && (
                    <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                      <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                      <span>{joinError || authError}</span>
                    </div>
                  )}
                </form>
              ) : (
                <form onSubmit={handleStartQuickDemo} className="space-y-4">
                  <div>
                    <label
                      htmlFor="demo-form-url"
                      className="block text-sm font-medium text-slate-800 mb-1.5"
                    >
                      วางลิงก์ Google Form เพื่อทดสอบ (เว้นว่างเพื่อใช้แบบทดสอบจำลอง)
                    </label>
                    <input
                      id="demo-form-url"
                      type="text"
                      value={demoUrl}
                      onChange={(e) => setDemoUrl(e.target.value)}
                      placeholder="https://docs.google.com/forms/d/e/.../viewform"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                      <span>ล็อกหน้าจอเมื่อฝ่าฝืนครบ</span>
                      <select
                        value={demoMaxViolations}
                        onChange={(e) => setDemoMaxViolations(Number(e.target.value))}
                        className="rounded-md border border-slate-300 px-2 py-1 text-xs font-mono text-slate-900 bg-white"
                      >
                        {[1, 2, 3, 5].map((n) => (
                          <option key={n} value={n}>
                            {n} ครั้ง
                          </option>
                        ))}
                      </select>
                    </label>

                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Play className="w-4 h-4" />
                      เริ่มทดลองโหมดเต็มหน้าจอ
                    </button>
                  </div>

                  {demoError && (
                    <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                      <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                      <span>{demoError}</span>
                    </div>
                  )}
                </form>
              )}
            </div>
          </div>

          {/* Right Architectural Editorial Visual */}
          <div className="lg:col-span-6">
            <div className="h-full min-h-[300px] lg:min-h-[440px] rounded-xl border border-slate-200 overflow-hidden bg-slate-900 relative">
              {!heroImgFailed ? (
                <img
                  src={HERO_IMAGE_PATH}
                  alt="ห้องสอบมาตรฐานที่เงียบสงบและเป็นระเบียบสำหรับการสอบออนไลน์"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-slate-900 text-slate-200">
                  <ShieldCheck className="w-12 h-12 text-blue-400 mb-3" />
                  <p className="text-base font-semibold">ExamLock Secure Testing Environment</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Full-Screen Google Form Wrapper & Live Proctoring
                  </p>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent p-6 text-white">
                <p className="text-xs text-slate-300 mb-1">
                  ออกแบบเพื่อการสอบที่โปร่งใสและยุติธรรม
                </p>
                <p className="text-sm sm:text-base font-semibold leading-snug">
                  ทำงานผ่านเว็บเบราว์เซอร์ได้ทันที ไม่ต้องติดตั้งโปรแกรมเสริมบนเครื่องนักเรียน
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Capabilities Strip */}
        <div
          id="protections"
          className="mt-10 bg-white border border-slate-200 rounded-xl grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-200"
        >
          <div className="p-6">
            <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm mb-2">
              <Maximize2 className="w-4 h-4 text-blue-700 shrink-0" />
              <span>01. ล็อกโหมดเต็มหน้าจอ</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              บังคับเปิด Full Screen ก่อนแสดงข้อสอบ หากกด Esc หรือย่อหน้าต่าง ระบบจะปิดบังแบบทดสอบและบันทึกการฝ่าฝืนทันที
            </p>
          </div>

          <div className="p-6">
            <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm mb-2">
              <EyeOff className="w-4 h-4 text-blue-700 shrink-0" />
              <span>02. จับตาสลับแท็บและหน้าต่าง</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              ตรวจจับการสลับแท็บและการเปิดโปรแกรมอื่นพร้อมจับเวลาเป็นวินาที โดยแยกแยะการคลิกทำ Google Form ไม่ให้แจ้งเตือนผิดพลาด
            </p>
          </div>

          <div className="p-6">
            <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm mb-2">
              <ShieldAlert className="w-4 h-4 text-blue-700 shrink-0" />
              <span>03. กันแคปหน้าจอและลายน้ำ</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              ดักจับ PrintScreen, Win+Shift+S, Cmd+Shift+3/4/5 กางม่านดำปิดบังเนื้อหาข้อสอบทันที พร้อมลายน้ำชื่อ-รหัสนักเรียนป้องกันถ่ายรูปจอ
            </p>
          </div>

          <div className="p-6">
            <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm mb-2">
              <Lock className="w-4 h-4 text-blue-700 shrink-0" />
              <span>04. ล็อกอัตโนมัติและคุมสอบสด</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              เมื่อฝ่าฝืนครบเกณฑ์ หน้าจอจะถูกล็อกทันที ครูสามารถดูไทม์ไลน์เหตุการณ์แบบเรียลไทม์ สั่งปลดล็อก ยุติการสอบ และดาวน์โหลด CSV
            </p>
          </div>
        </div>
      </section>

      {/* Teacher Workflow Section */}
      <section
        id="for-teachers"
        className="border-t border-slate-200 bg-white py-14"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-blue-700 mb-2">
                ขั้นตอนการจัดสอบสำหรับผู้สอน
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
                เปลี่ยน Google Form เดิมให้เป็นห้องสอบที่ควบคุมได้ใน 3 ขั้นตอน
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenTeacherDashboard}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
            >
              <span>เปิดแดชบอร์ดผู้สอน</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="border-t border-slate-200 pt-5">
              <div className="font-mono text-xs font-semibold text-slate-400 mb-2">
                01
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-2">
                สร้างห้องสอบและวางลิงก์ Google Form
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                คัดลอกลิงก์เต็ม <code className="text-xs text-slate-800">docs.google.com/forms/d/e/.../viewform</code> วางในระบบ ตั้งเวลาสอบ จำนวนครั้งเตือนสูงสุด และเลือกเปิดมาตรการป้องกันที่ต้องการ
              </p>
            </div>

            <div className="border-t border-slate-200 pt-5">
              <div className="font-mono text-xs font-semibold text-slate-400 mb-2">
                02
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-2">
                แชร์ลิงก์หรือรหัส 6 หลักให้นักเรียน
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                ส่งลิงก์ห้องสอบหรือรหัส 6 หลักผ่านห้องเรียนออนไลน์ นักเรียนยืนยันตัวตน กรอกรหัสนักเรียน และกดเข้าโหมดเต็มหน้าจอเพื่อเริ่มทำ Google Form ได้ทันที
              </p>
            </div>

            <div className="border-t border-slate-200 pt-5">
              <div className="font-mono text-xs font-semibold text-slate-400 mb-2">
                03
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-2">
                ติดตามผลแบบเรียลไทม์และส่งออกรายงาน
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                ตรวจสอบจำนวนครั้งการสลับแท็บ ออกจากเต็มหน้าจอ หรือแคปหน้าจอของนักเรียนทุกคนแบบสด สั่งปลดล็อกให้สอบต่อเมื่อตรวจสอบแล้ว และส่งออกไฟล์ CSV เก็บเป็นหลักฐาน
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
