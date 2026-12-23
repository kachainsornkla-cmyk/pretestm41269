import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Play,
  Plus,
  Power,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  deleteExam,
  subscribeTeacherExams,
  toggleExamActive,
} from '../lib/examService';
import { DEMO_FORM_SENTINEL, type ExamConfig } from '../types/exam';
import { ExamFormModal } from './ExamFormModal';
import { LiveMonitorPanel } from './LiveMonitorPanel';

interface TeacherDashboardProps {
  teacherId: string;
  teacherName: string;
  onPreviewExam: (exam: ExamConfig) => void;
}

export function TeacherDashboard({
  teacherId,
  teacherName,
  onPreviewExam,
}: TeacherDashboardProps) {
  const [exams, setExams] = useState<ExamConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<ExamConfig | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeTeacherExams(
      teacherId,
      (list) => {
        setExams(list);
        setLoading(false);
        setSelectedCode((prev) => {
          if (prev && list.some((e) => e.examCode === prev)) return prev;
          return list[0]?.examCode ?? null;
        });
      },
      () => {
        setLoading(false);
      },
    );
    return unsub;
  }, [teacherId]);

  const selectedExam = exams.find((e) => e.examCode === selectedCode) ?? null;

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard fallback ignored silently
    }
  };

  const getStudentLink = (code: string) => {
    const url = new URL(window.location.href);
    url.search = `?code=${encodeURIComponent(code)}`;
    url.hash = '';
    return url.toString();
  };

  const handleToggleActive = async (exam: ExamConfig) => {
    await toggleExamActive(exam.examCode, !exam.isActive);
  };

  const handleDeleteExam = async (code: string) => {
    await deleteExam(code);
    setConfirmDeleteCode(null);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Workspace Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200 mb-6">
        <div>
          <p className="text-xs font-medium text-slate-500 mb-1">
            ศูนย์ควบคุมการสอบสำหรับผู้สอน · {teacherName}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            จัดการห้องสอบและติดตามผลแบบเรียลไทม์
          </h1>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingExam(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          สร้างห้องสอบใหม่
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
            ))}
          </div>
          <div className="lg:col-span-8 h-96 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      ) : exams.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center max-w-2xl mx-auto my-8">
          <ShieldCheck className="w-10 h-10 text-blue-700 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-slate-900 mb-2">
            เริ่มต้นสร้างห้องสอบครอบ Google Form ห้องแรกของคุณ
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed mb-6 max-w-md mx-auto">
            วางลิงก์ Google Form กำหนดเวลาสอบและกติกาการป้องกันการโกง จากนั้นส่งรหัสหรือลิงก์ห้องสอบให้นักเรียนเพื่อติดตามพฤติกรรมได้ทันที
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingExam(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            สร้างห้องสอบแรกเลย
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Sidebar: Teacher's Exam Rooms */}
          <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                ห้องสอบของคุณ ({exams.length})
              </span>
            </div>
            <ul className="divide-y divide-slate-200">
              {exams.map((exam) => {
                const active = exam.examCode === selectedCode;
                return (
                  <li key={exam.examCode}>
                    <button
                      type="button"
                      onClick={() => setSelectedCode(exam.examCode)}
                      className={`w-full text-left p-4 transition-colors block ${
                        active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-mono text-xs font-bold tracking-wider text-blue-800">
                          {exam.examCode}
                        </span>
                        <span
                          className={`text-xs font-medium ${
                            exam.isActive ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {exam.isActive ? 'เปิดรับสอบ' : 'ปิดรับสอบ'}
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {exam.title}
                      </div>
                      <div className="mt-1 text-xs text-slate-500 truncate">
                        {exam.subject || 'ทั่วไป'} ·{' '}
                        <span className="font-mono tabular-nums">{exam.durationMinutes} นาที</span> ·{' '}
                        <span className="font-mono tabular-nums">ล็อก {exam.maxViolations} ครั้ง</span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          {/* Right Workspace: Selected Exam Controls + Live Proctoring Monitor */}
          <section className="lg:col-span-8 space-y-6">
            {selectedExam && (
              <>
                <div className="bg-white border border-slate-200 rounded-xl p-6">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mb-1.5">
                        <span className="font-mono font-bold text-blue-800">
                          รหัส {selectedExam.examCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{selectedExam.subject || 'ไม่ระบุรายวิชา'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {selectedExam.durationMinutes} นาที
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            selectedExam.isActive
                              ? 'text-emerald-700 font-medium'
                              : 'text-slate-500 font-medium'
                          }
                        >
                          {selectedExam.isActive ? 'กำลังเปิดห้องสอบ' : 'ปิดห้องสอบชั่วคราว'}
                        </span>
                      </div>
                      <h2 className="text-xl font-bold text-slate-900">
                        {selectedExam.title}
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onPreviewExam(selectedExam)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5" />
                        ทดลองสอบ
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(selectedExam)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                      >
                        <Power className="w-3.5 h-3.5" />
                        {selectedExam.isActive ? 'ปิดห้องสอบ' : 'เปิดห้องสอบ'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingExam(selectedExam);
                          setModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        แก้ไข
                      </button>
                      {confirmDeleteCode === selectedExam.examCode ? (
                        <button
                          type="button"
                          onClick={() => void handleDeleteExam(selectedExam.examCode)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg whitespace-nowrap"
                        >
                          ยืนยันลบห้องสอบ
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCode(selectedExam.examCode)}
                          className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                          title="ลบห้องสอบ"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Shareable Student Link Bar */}
                  <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 font-mono text-xs text-slate-700 truncate">
                      {getStudentLink(selectedExam.examCode)}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(
                            getStudentLink(selectedExam.examCode),
                            `link-${selectedExam.examCode}`,
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
                      >
                        {copiedId === `link-${selectedExam.examCode}` ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            คัดลอกลิงก์แล้ว
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            คัดลอกลิงก์ให้นักเรียน
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(
                            selectedExam.examCode,
                            `code-${selectedExam.examCode}`,
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                      >
                        {copiedId === `code-${selectedExam.examCode}`
                          ? 'คัดลอกรหัสแล้ว'
                          : 'คัดลอกรหัส'}
                      </button>
                    </div>
                  </div>

                  {/* Active Anti-Cheat Policy Summary */}
                  <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span>
                      แหล่งข้อสอบ:{' '}
                      {selectedExam.formUrl === DEMO_FORM_SENTINEL ? (
                        <strong className="text-slate-700">แบบทดสอบจำลอง</strong>
                      ) : (
                        <a
                          href={selectedExam.formUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                        >
                          Google Form ภายนอก
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      มาตรการ:{' '}
                      {[
                        selectedExam.requireFullscreen && 'เต็มหน้าจอ',
                        selectedExam.detectTabSwitch && 'ตรวจจับสลับแท็บ',
                        selectedExam.detectScreenshot && 'กันแคปหน้าจอ',
                        selectedExam.blockShortcuts && 'บล็อกคีย์ลัด',
                        selectedExam.showWatermark && 'ลายน้ำ',
                      ]
                        .filter(Boolean)
                        .join(' / ')}
                    </span>
                  </div>
                </div>

                {/* Live Student Proctoring Panel */}
                <LiveMonitorPanel exam={selectedExam} teacherId={teacherId} />
              </>
            )}
          </section>
        </div>
      )}

      {modalOpen && (
        <ExamFormModal
          teacherId={teacherId}
          teacherName={teacherName}
          editingExam={editingExam}
          onClose={() => {
            setModalOpen(false);
            setEditingExam(null);
          }}
          onSaved={(code) => {
            setModalOpen(false);
            setEditingExam(null);
            setSelectedCode(code);
          }}
        />
      )}
    </div>
  );
}
