import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Lock,
  Search,
  ShieldAlert,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  subscribeExamSessions,
  subscribeSessionViolations,
  teacherDeleteSession,
  teacherUpdateSessionStatus,
} from '../lib/examService';
import {
  STATUS_LABELS,
  VIOLATION_LABELS,
  type ExamConfig,
  type ExamSession,
  type SessionStatus,
  type ViolationEvent,
} from '../types/exam';

interface LiveMonitorPanelProps {
  exam: ExamConfig;
  teacherId: string;
}

type StatusFilter = 'all' | SessionStatus;

function formatTimestamp(ts?: { toMillis: () => number } | null): string {
  if (!ts) return '—';
  return new Date(ts.toMillis()).toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function StatusDisplay({ status }: { status: SessionStatus }) {
  if (status === 'in_progress') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        {STATUS_LABELS[status]}
      </span>
    );
  }
  if (status === 'locked') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
        <Lock className="w-3.5 h-3.5 shrink-0" />
        {STATUS_LABELS[status]}
      </span>
    );
  }
  if (status === 'submitted') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        {STATUS_LABELS[status]}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 whitespace-nowrap">
      <Ban className="w-3.5 h-3.5 shrink-0" />
      {STATUS_LABELS[status]}
    </span>
  );
}

export function LiveMonitorPanel({ exam, teacherId }: LiveMonitorPanelProps) {
  const [sessions, setSessions] = useState<ExamSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [selectedViolations, setSelectedViolations] = useState<ViolationEvent[]>([]);
  const [loadingViolations, setLoadingViolations] = useState(false);
  const [busySessionId, setBusySessionId] = useState<string | null>(null);
  const [confirmResetId, setConfirmResetId] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setSelectedSessionId(null);
    const unsub = subscribeExamSessions(
      exam.examCode,
      teacherId,
      (data) => {
        setSessions(data);
        setLoading(false);
      },
      () => {
        setLoading(false);
      },
    );
    return unsub;
  }, [exam.examCode, teacherId]);

  useEffect(() => {
    if (!selectedSessionId) {
      setSelectedViolations([]);
      return;
    }
    setLoadingViolations(true);
    const unsub = subscribeSessionViolations(
      exam.examCode,
      selectedSessionId,
      (events) => {
        setSelectedViolations(events);
        setLoadingViolations(false);
      },
      () => {
        setLoadingViolations(false);
      },
    );
    return unsub;
  }, [exam.examCode, selectedSessionId]);

  const metrics = useMemo(() => {
    let inProgress = 0;
    let locked = 0;
    let submitted = 0;
    let flagged = 0;
    for (const s of sessions) {
      if (s.status === 'in_progress') inProgress++;
      if (s.status === 'locked') locked++;
      if (s.status === 'submitted') submitted++;
      if (s.violationCount > 0) flagged++;
    }
    return { total: sessions.length, inProgress, locked, submitted, flagged };
  }, [sessions]);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sessions.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.studentName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        s.classroom.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, sessions, statusFilter]);

  const selectedSession = useMemo(
    () => sessions.find((s) => s.sessionId === selectedSessionId) ?? null,
    [selectedSessionId, sessions],
  );

  const handleStatusAction = async (
    sessionId: string,
    targetStatus: 'in_progress' | 'locked' | 'terminated',
  ) => {
    setBusySessionId(sessionId);
    try {
      await teacherUpdateSessionStatus(exam.examCode, sessionId, targetStatus);
    } finally {
      setBusySessionId(null);
    }
  };

  const handleResetSession = async (sessionId: string) => {
    setBusySessionId(sessionId);
    try {
      await teacherDeleteSession(exam.examCode, sessionId);
      if (selectedSessionId === sessionId) {
        setSelectedSessionId(null);
      }
      setConfirmResetId(null);
    } finally {
      setBusySessionId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'รหัสนักเรียน',
      'ชื่อ-นามสกุล',
      'ห้องเรียน',
      'สถานะ',
      'ฝ่าฝืนรวม',
      'สลับแท็บ/หน้าต่าง',
      'ออกจากเต็มหน้าจอ',
      'แคปหน้าจอ',
      'คีย์ลัดต้องห้าม',
      'เวลาออกนอกจอ(วินาที)',
      'เวลาเริ่มสอบ',
    ];
    const escapeCell = (val: string | number) =>
      `"${String(val).replace(/"/g, '""')}"`;

    const rows = sessions.map((s) =>
      [
        s.studentCode,
        s.studentName,
        s.classroom || '-',
        STATUS_LABELS[s.status],
        s.violationCount,
        s.tabSwitchCount,
        s.fullscreenExitCount,
        s.screenshotAttemptCount,
        s.shortcutAttemptCount,
        s.totalAwaySeconds,
        formatTimestamp(s.startedAt),
      ]
        .map(escapeCell)
        .join(','),
    );

    const csv = '\uFEFF' + [headers.map(escapeCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `examlock-${exam.examCode}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* 4-column Real-time KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl bg-white divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">ผู้เข้าสอบทั้งหมด</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {metrics.total}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            มีประวัติเตือน {metrics.flagged} คน
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">กำลังทำข้อสอบ</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-blue-700">
            {metrics.inProgress}
          </div>
          <div className="mt-1 text-xs text-slate-500">อัปเดตสถานะอัตโนมัติ</div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">ถูกล็อกหน้าจอ</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-red-700">
            {metrics.locked}
          </div>
          <div className="mt-1 text-xs text-slate-500">รอครูตรวจสอบ / ปลดล็อก</div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">ส่งข้อสอบเรียบร้อย</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {metrics.submitted}
          </div>
          <div className="mt-1 text-xs text-slate-500">สิ้นสุดรอบการสอบแล้ว</div>
        </div>
      </div>

      {/* Filter & Export Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาชื่อ รหัส หรือห้อง..."
              className="pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 w-60 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {(
              [
                ['all', 'ทั้งหมด'],
                ['in_progress', 'กำลังสอบ'],
                ['locked', 'ถูกล็อก'],
                ['submitted', 'ส่งแล้ว'],
                ['terminated', 'ยุติแล้ว'],
              ] as [StatusFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={sessions.length === 0}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
        >
          <Download className="w-3.5 h-3.5" />
          ดาวน์โหลดรายงาน CSV
        </button>
      </div>

      {/* Main Table + Inspector Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div
          className={`bg-white border border-slate-200 rounded-xl overflow-hidden ${
            selectedSession ? 'xl:col-span-8' : 'xl:col-span-12'
          }`}
        >
          {loading ? (
            <div className="p-8 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-11 bg-slate-100 rounded-md animate-pulse" />
              ))}
            </div>
          ) : filteredSessions.length === 0 ? (
            <div className="p-12 text-center">
              <ShieldAlert className="w-8 h-8 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-800">
                {sessions.length === 0
                  ? 'ยังไม่มีนักเรียนเข้าสู่ห้องสอบนี้'
                  : 'ไม่พบรายชื่อนักเรียนที่ตรงกับตัวกรอง'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {sessions.length === 0
                  ? `คัดลอกลิงก์ห้องสอบหรือรหัส ${exam.examCode} ส่งให้นักเรียน เมื่อเริ่มสอบรายชื่อจะแสดงที่นี่แบบเรียลไทม์`
                  : 'ลองล้างคำค้นหาหรือเปลี่ยนตัวกรองสถานะ'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">ผู้เข้าสอบ</th>
                    <th className="py-3 px-4">สถานะ</th>
                    <th className="py-3 px-4 text-right">ฝ่าฝืนรวม</th>
                    <th className="py-3 px-4 text-right">สลับแท็บ</th>
                    <th className="py-3 px-4 text-right">ออกเต็มจอ</th>
                    <th className="py-3 px-4 text-right">แคปจอ</th>
                    <th className="py-3 px-4 text-right">ออกนอกจอ</th>
                    <th className="py-3 px-4 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filteredSessions.map((s) => {
                    const isSelected = selectedSessionId === s.sessionId;
                    const isBusy = busySessionId === s.sessionId;
                    return (
                      <tr
                        key={s.sessionId}
                        className={`transition-colors ${
                          isSelected
                            ? 'bg-blue-50/50'
                            : s.status === 'locked'
                              ? 'bg-red-50/40 hover:bg-red-50/70'
                              : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">
                            {s.studentName}
                          </div>
                          <div className="text-xs text-slate-500 font-mono tabular-nums">
                            {s.studentCode}
                            {s.classroom ? ` · ${s.classroom}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <StatusDisplay status={s.status} />
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          <span
                            className={`font-semibold ${
                              s.violationCount >= exam.maxViolations
                                ? 'text-red-700'
                                : s.violationCount > 0
                                  ? 'text-amber-700'
                                  : 'text-slate-600'
                            }`}
                          >
                            {s.violationCount}/{exam.maxViolations}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {s.tabSwitchCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {s.fullscreenExitCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {s.screenshotAttemptCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                          {s.totalAwaySeconds}s
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedSessionId(isSelected ? null : s.sessionId)
                              }
                              title="ดูบันทึกพฤติกรรม"
                              className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors"
                            >
                              <Eye className="w-4 h-4" />
                            </button>

                            {s.status === 'locked' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleStatusAction(s.sessionId, 'in_progress')
                                }
                                title="ปลดล็อกให้สอบต่อ"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-md whitespace-nowrap"
                              >
                                <Unlock className="w-3.5 h-3.5" />
                                ปลดล็อก
                              </button>
                            )}

                            {s.status === 'in_progress' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleStatusAction(s.sessionId, 'locked')
                                }
                                title="สั่งล็อกหน้าจอนักเรียนทันที"
                                className="p-1.5 text-amber-700 hover:bg-amber-50 rounded-md transition-colors"
                              >
                                <Lock className="w-4 h-4" />
                              </button>
                            )}

                            {(s.status === 'in_progress' || s.status === 'locked') && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleStatusAction(s.sessionId, 'terminated')
                                }
                                title="ยุติการสอบของนักเรียนคนนี้"
                                className="p-1.5 text-red-700 hover:bg-red-50 rounded-md transition-colors"
                              >
                                <Ban className="w-4 h-4" />
                              </button>
                            )}

                            {confirmResetId === s.sessionId ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleResetSession(s.sessionId)}
                                className="px-2 py-1 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md whitespace-nowrap"
                              >
                                ยืนยันลบ
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmResetId(s.sessionId)}
                                title="ลบประวัติเพื่ออนุญาตให้เข้าสอบใหม่"
                                className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Selected Student Violation Audit Drawer */}
        {selectedSession && (
          <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {selectedSession.studentName}
                </h3>
                <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                  {selectedSession.studentCode} · เริ่มสอบ {formatTimestamp(selectedSession.startedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSessionId(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
                aria-label="ปิดรายละเอียด"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-200 bg-slate-50/70 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-500 block">สถานะปัจจุบัน</span>
                <div className="mt-1">
                  <StatusDisplay status={selectedSession.status} />
                </div>
              </div>
              <div>
                <span className="text-slate-500 block">รวมเวลาออกนอกหน้าจอ</span>
                <span className="mt-1 block font-mono tabular-nums font-semibold text-slate-900">
                  {selectedSession.totalAwaySeconds} วินาที
                </span>
              </div>
            </div>

            <div className="p-4 max-h-[420px] overflow-y-auto">
              <div className="text-xs font-semibold text-slate-700 mb-3">
                ไทม์ไลน์บันทึกพฤติกรรม ({selectedViolations.length} รายการ)
              </div>

              {loadingViolations ? (
                <div className="space-y-2.5">
                  <div className="h-14 bg-slate-100 rounded-md animate-pulse" />
                  <div className="h-14 bg-slate-100 rounded-md animate-pulse" />
                </div>
              ) : selectedViolations.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-2" />
                  ไม่พบเหตุการณ์ฝ่าฝืนในรอบสอบนี้
                </div>
              ) : (
                <ol className="space-y-3">
                  {selectedViolations.map((ev) => (
                    <li
                      key={ev.violationId}
                      className="pb-3 border-b border-slate-100 last:border-0 last:pb-0 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-red-700">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          {VIOLATION_LABELS[ev.type]}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 shrink-0">
                          {formatTimestamp(ev.createdAt)}
                        </span>
                      </div>
                      <p className="text-slate-600 leading-relaxed">{ev.detail}</p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
