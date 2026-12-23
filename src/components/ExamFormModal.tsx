import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, X } from 'lucide-react';
import { createExam, updateExamConfig } from '../lib/examService';
import { generateExamCode, normalizeGoogleFormUrl } from '../lib/formUrl';
import { sanitizeExamCode, SCHEMA_LIMITS } from '../lib/validation';
import { DEMO_FORM_SENTINEL, type ExamConfig } from '../types/exam';

interface ExamFormModalProps {
  teacherId: string;
  teacherName: string;
  editingExam?: ExamConfig | null;
  onClose: () => void;
  onSaved: (examCode: string) => void;
}

export function ExamFormModal({
  teacherId,
  teacherName,
  editingExam,
  onClose,
  onSaved,
}: ExamFormModalProps) {
  const isEditing = Boolean(editingExam);

  const [examCode, setExamCode] = useState(
    editingExam?.examCode ?? generateExamCode(),
  );
  const [title, setTitle] = useState(editingExam?.title ?? '');
  const [subject, setSubject] = useState(editingExam?.subject ?? '');
  const [description, setDescription] = useState(editingExam?.description ?? '');
  const [useDemoForm, setUseDemoForm] = useState(
    editingExam ? editingExam.formUrl === DEMO_FORM_SENTINEL : false,
  );
  const [rawFormUrl, setRawFormUrl] = useState(
    editingExam && editingExam.formUrl !== DEMO_FORM_SENTINEL
      ? editingExam.formUrl
      : '',
  );
  const [durationMinutes, setDurationMinutes] = useState(
    editingExam?.durationMinutes ?? 60,
  );
  const [maxViolations, setMaxViolations] = useState(
    editingExam?.maxViolations ?? 3,
  );
  const [isActive, setIsActive] = useState(editingExam?.isActive ?? true);
  const [requireFullscreen, setRequireFullscreen] = useState(
    editingExam?.requireFullscreen ?? true,
  );
  const [detectTabSwitch, setDetectTabSwitch] = useState(
    editingExam?.detectTabSwitch ?? true,
  );
  const [detectScreenshot, setDetectScreenshot] = useState(
    editingExam?.detectScreenshot ?? true,
  );
  const [blockShortcuts, setBlockShortcuts] = useState(
    editingExam?.blockShortcuts ?? true,
  );
  const [showWatermark, setShowWatermark] = useState(
    editingExam?.showWatermark ?? true,
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedUrl = useDemoForm
    ? { ok: true, embedUrl: DEMO_FORM_SENTINEL, isDemo: true }
    : normalizeGoogleFormUrl(rawFormUrl);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanCode = sanitizeExamCode(examCode);
    if (cleanCode.length < SCHEMA_LIMITS.EXAM_CODE_MIN) {
      setError('รหัสห้องสอบต้องมีตัวอักษรภาษาอังกฤษพิมพ์ใหญ่หรือตัวเลขอย่างน้อย 4 ตัวอักษร');
      return;
    }
    if (!title.trim()) {
      setError('กรุณาระบุชื่อแบบทดสอบ');
      return;
    }
    if (!useDemoForm && !rawFormUrl.trim()) {
      setError('กรุณาวางลิงก์ Google Form หรือเลือกใช้แบบทดสอบจำลอง');
      return;
    }
    if (!parsedUrl.ok) {
      setError(parsedUrl.error ?? 'ลิงก์ Google Form ไม่ถูกต้อง');
      return;
    }

    setSaving(true);
    try {
      if (isEditing && editingExam) {
        await updateExamConfig(editingExam.examCode, {
          title,
          subject,
          description,
          formUrl: parsedUrl.embedUrl,
          teacherName,
          durationMinutes,
          maxViolations,
          isActive,
          requireFullscreen,
          detectTabSwitch,
          detectScreenshot,
          blockShortcuts,
          showWatermark,
        });
        onSaved(editingExam.examCode);
      } else {
        const created = await createExam({
          examCode: cleanCode,
          title,
          subject,
          description,
          formUrl: parsedUrl.embedUrl,
          teacherId,
          teacherName,
          durationMinutes,
          maxViolations,
          isActive,
          requireFullscreen,
          detectTabSwitch,
          detectScreenshot,
          blockShortcuts,
          showWatermark,
        });
        onSaved(created.examCode);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกห้องสอบได้');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl my-8 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            {isEditing ? `แก้ไขห้องสอบ ${editingExam?.examCode}` : 'สร้างห้องสอบครอบ Google Form ใหม่'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md transition-colors"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Exam Code & Subject */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="exam-code-input"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                รหัสเข้าห้องสอบ (Exam Code)
              </label>
              <div className="flex gap-2">
                <input
                  id="exam-code-input"
                  type="text"
                  required
                  disabled={isEditing}
                  maxLength={SCHEMA_LIMITS.EXAM_CODE_MAX}
                  value={examCode}
                  onChange={(e) => setExamCode(sanitizeExamCode(e.target.value))}
                  className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono uppercase tracking-wider text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                {!isEditing && (
                  <button
                    type="button"
                    onClick={() => setExamCode(generateExamCode())}
                    title="สุ่มรหัสใหม่"
                    className="px-3 py-2 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 transition-colors"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                ภาษาอังกฤษพิมพ์ใหญ่และตัวเลข 4–20 ตัวอักษร
              </p>
            </div>

            <div>
              <label
                htmlFor="exam-subject"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                รายวิชา / หมวดหมู่
              </label>
              <input
                id="exam-subject"
                type="text"
                maxLength={SCHEMA_LIMITS.SUBJECT_MAX}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="เช่น คณิตศาสตร์พื้นฐาน ม.5"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Exam Title */}
          <div>
            <label
              htmlFor="exam-title"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              ชื่อแบบทดสอบ
            </label>
            <input
              id="exam-title"
              type="text"
              required
              maxLength={SCHEMA_LIMITS.TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="เช่น แบบทดสอบกลางภาคเรียนที่ 2 ปีการศึกษา 2569"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {/* Google Form URL Section */}
          <div className="pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between gap-4 mb-2">
              <label
                htmlFor="exam-form-url"
                className="text-sm font-medium text-slate-800"
              >
                ลิงก์ Google Form ที่ต้องการครอบ
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useDemoForm}
                  onChange={(e) => setUseDemoForm(e.target.checked)}
                  className="accent-blue-700"
                />
                ใช้แบบทดสอบจำลองของระบบแทน
              </label>
            </div>

            {!useDemoForm ? (
              <>
                <input
                  id="exam-form-url"
                  type="url"
                  required
                  maxLength={SCHEMA_LIMITS.FORM_URL_MAX}
                  value={rawFormUrl}
                  onChange={(e) => setRawFormUrl(e.target.value)}
                  placeholder="https://docs.google.com/forms/d/e/1FAIpQL.../viewform"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                  วางลิงก์แบบเต็มจากปุ่ม “ส่ง (Send)” ใน Google Form (ระบบจะเติม <code className="text-slate-700">?embedded=true</code> ให้อัตโนมัติ ไม่ควรใช้ลิงก์ย่อ forms.gle)
                </p>

                {rawFormUrl.trim() && !parsedUrl.ok && (
                  <div className="mt-2 flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{parsedUrl.error}</span>
                  </div>
                )}
                {rawFormUrl.trim() && parsedUrl.ok && parsedUrl.warning && (
                  <div className="mt-2 flex items-start gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{parsedUrl.warning}</span>
                  </div>
                )}
                {rawFormUrl.trim() && parsedUrl.ok && !parsedUrl.warning && (
                  <div className="mt-2 flex items-center gap-2 text-xs text-emerald-700">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>ลิงก์ Google Form พร้อมฝังในโหมดเต็มหน้าจอแล้ว</span>
                  </div>
                )}
              </>
            ) : (
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
                ห้องสอบนี้จะแสดงแบบทดสอบจำลองของระบบ เพื่อให้คุณและนักเรียนทดสอบระบบเต็มหน้าจอ การจับสลับแท็บ และการล็อกหน้าจอได้ทันที
              </div>
            )}
          </div>

          {/* Duration & Max Violations */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="exam-duration"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                เวลาในการทำข้อสอบ (นาที)
              </label>
              <input
                id="exam-duration"
                type="number"
                min={SCHEMA_LIMITS.DURATION_MIN}
                max={SCHEMA_LIMITS.DURATION_MAX}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="exam-max-violations"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                จำนวนครั้งฝ่าฝืนสูงสุดก่อนล็อกหน้าจอ
              </label>
              <input
                id="exam-max-violations"
                type="number"
                min={SCHEMA_LIMITS.MAX_VIOLATIONS_MIN}
                max={SCHEMA_LIMITS.MAX_VIOLATIONS_MAX}
                value={maxViolations}
                onChange={(e) => setMaxViolations(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Instructions */}
          <div>
            <label
              htmlFor="exam-desc"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              คำชี้แจงก่อนเริ่มสอบ (ไม่บังคับ)
            </label>
            <textarea
              id="exam-desc"
              rows={2}
              maxLength={SCHEMA_LIMITS.DESCRIPTION_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="เช่น ไม่อนุญาตให้เปิดเอกสารหรือเครื่องคิดเลข หากมีปัญหาให้ยกมือแจ้งผู้คุมสอบ"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {/* Anti-Cheat Protection Toggles */}
          <div className="pt-2 border-t border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              ตั้งค่าระบบป้องกันการโกง
            </h3>
            <div className="space-y-2.5 text-sm">
              {[
                {
                  checked: requireFullscreen,
                  onChange: setRequireFullscreen,
                  label: 'บังคับโหมดเต็มหน้าจอ (Full Screen Lock)',
                  desc: 'ปิดบังข้อสอบและแจ้งเตือนทันทีหากนักเรียนกด Esc หรือออกจากเต็มหน้าจอ',
                },
                {
                  checked: detectTabSwitch,
                  onChange: setDetectTabSwitch,
                  label: 'จับตาดูการสลับแท็บและหน้าต่าง (Tab & Focus Monitor)',
                  desc: 'ตรวจจับและนับเวลาที่สลับไปแท็บอื่นหรือโปรแกรมอื่นโดยไม่แจ้งเตือนผิดพลาดเมื่อคลิกทำ Google Form',
                },
                {
                  checked: detectScreenshot,
                  onChange: setDetectScreenshot,
                  label: 'ป้องกันและตรวจจับการจับภาพหน้าจอ (Screenshot Guard)',
                  desc: 'ดักจับ PrintScreen, Win+Shift+S, Cmd+Shift+3/4/5 พร้อมกางม่านดำปิดบังข้อสอบทันที',
                },
                {
                  checked: blockShortcuts,
                  onChange: setBlockShortcuts,
                  label: 'บล็อกคลิกขวา คัดลอก พิมพ์ และ DevTools',
                  desc: 'ป้องกัน Ctrl+C/P/S/U, F12, คลิกขวา และการย่อแบ่งครึ่งหน้าจอ',
                },
                {
                  checked: showWatermark,
                  onChange: setShowWatermark,
                  label: 'ลายน้ำระบุตัวตนผู้เข้าสอบ (Anti-Leak Watermark)',
                  desc: 'แสดงชื่อและรหัสนักเรียนแบบจางบนพื้นที่สอบเพื่อป้องกันการถ่ายรูปหน้าจอด้วยมือถือ',
                },
                {
                  checked: isActive,
                  onChange: setIsActive,
                  label: 'เปิดห้องสอบให้นักเรียนเข้าทำได้ทันที',
                  desc: 'สามารถเปิดหรือปิดรับการเข้าสอบได้ทุกเมื่อจากหน้าแดชบอร์ด',
                },
              ].map((item, idx) => (
                <label
                  key={idx}
                  className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) => item.onChange(e.target.checked)}
                    className="mt-1 accent-blue-700 w-4 h-4 shrink-0"
                  />
                  <div>
                    <div className="font-medium text-slate-900">{item.label}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{item.desc}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {saving ? 'กำลังบันทึก...' : isEditing ? 'บันทึกการแก้ไข' : 'สร้างห้องสอบ'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
