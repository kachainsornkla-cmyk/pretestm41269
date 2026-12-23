import React, { useState } from 'react';
import { CheckCircle2, Send } from 'lucide-react';

interface DemoExamFormProps {
  title: string;
  studentName: string;
  studentCode: string;
  onDemoSubmitted?: () => void;
}

const SAMPLE_QUESTIONS = [
  {
    id: 'q1',
    prompt: '1. เมื่อนักเรียนกดสลับแท็บหรือย่อหน้าต่างระหว่างทำแบบทดสอบ ระบบ ExamLock จะดำเนินการอย่างไร?',
    options: [
      'บันทึกเวลาที่สลับออก นับจำนวนครั้งการฝ่าฝืน และส่งข้อมูลแจ้งครูผู้คุมสอบทันที',
      'ไม่บันทึกข้อมูลใด ๆ และปล่อยให้เปิดแท็บใหม่ได้ตามปกติ',
      'ปิดเบราว์เซอร์อัตโนมัติโดยไม่แจ้งเตือน',
      'ลบคำตอบใน Google Form ทั้งหมดทันที',
    ],
  },
  {
    id: 'q2',
    prompt: '2. ข้อใดคือรูปแบบลิงก์ Google Form ที่รองรับการแสดงผลภายในกรอบห้องสอบได้ถูกต้องที่สุด?',
    options: [
      'https://docs.google.com/forms/d/e/.../viewform?embedded=true',
      'https://forms.gle/... (ลิงก์ย่อ)',
      'ลิงก์หน้าแดชบอร์ด Google Drive',
      'ไฟล์ PDF ที่ยังไม่ได้อัปโหลด',
    ],
  },
  {
    id: 'q3',
    prompt: '3. หากจำนวนครั้งการฝ่าฝืนครบตามเกณฑ์ที่ครูกำหนด ระบบจะทำอย่างไร?',
    options: [
      'ล็อกหน้าจอข้อสอบทันที และรอให้ครูผู้คุมสอบปลดล็อกจากแดชบอร์ดเรียลไทม์',
      'ให้คะแนนเต็มอัตโนมัติ',
      'รีเซ็ตเวลาสอบเป็นเริ่มต้นใหม่',
      'ส่งอีเมลเชิญเข้าห้องสอบใหม่',
    ],
  },
];

export function DemoExamForm({
  title,
  studentName,
  studentCode,
  onDemoSubmitted,
}: DemoExamFormProps) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [shortAnswer, setShortAnswer] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    onDemoSubmitted?.();
  };

  if (submitted) {
    return (
      <div className="h-full w-full overflow-y-auto bg-slate-100 py-10 px-4">
        <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-xl p-8">
          <div className="flex items-center gap-3 text-emerald-700 mb-3">
            <CheckCircle2 className="w-6 h-6 shrink-0" />
            <h2 className="text-xl font-bold text-slate-900">
              บันทึกคำตอบแบบทดสอบจำลองเรียบร้อยแล้ว
            </h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            ระบบได้รับคำตอบของ {studentName} ({studentCode}) แล้ว กรุณากดปุ่ม
            <span className="font-semibold text-slate-900"> “ยืนยันส่งข้อสอบและออก” </span>
            ที่แถบด้านบนเพื่อปิดรอบการสอบอย่างสมบูรณ์
          </p>
          <div className="text-xs text-slate-500 border-t border-slate-200 pt-4">
            หมายเหตุ: นี่คือแบบทดสอบจำลองภายในระบบ เมื่อผู้สอนสร้างห้องสอบจริงด้วยลิงก์ Google Form ส่วนนี้จะแสดง Google Form ของผู้สอนโดยตรง
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full overflow-y-auto bg-slate-100 py-8 px-4">
      <form onSubmit={handleSubmit} className="max-w-2xl mx-auto space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="h-2 bg-blue-700 w-full" />
          <div className="p-6">
            <p className="text-xs font-medium text-blue-700 mb-1">
              แบบทดสอบจำลองสำหรับทดสอบระบบล็อกหน้าจอ (Google Form Preview)
            </p>
            <h2 className="text-2xl font-bold text-slate-900 mb-2">{title}</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              ลองทดสอบสลับแท็บ กดปุ่ม Esc เพื่อออกจากโหมดเต็มหน้าจอ กดปุ่ม PrintScreen หรือคลิกขวา เพื่อดูการทำงานของระบบป้องกันการโกงแบบเรียลไทม์
            </p>
            <div className="mt-4 pt-4 border-t border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
              <span>ผู้เข้าสอบ: <strong className="text-slate-800">{studentName}</strong></span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">รหัส: {studentCode}</span>
            </div>
          </div>
        </div>

        {SAMPLE_QUESTIONS.map((q) => (
          <div key={q.id} className="bg-white border border-slate-200 rounded-xl p-6">
            <p className="text-base font-medium text-slate-900 mb-4 leading-relaxed">
              {q.prompt}
            </p>
            <div className="space-y-2.5">
              {q.options.map((option, idx) => {
                const selected = answers[q.id] === idx;
                return (
                  <label
                    key={idx}
                    className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                      selected
                        ? 'border-blue-600 bg-blue-50/60 text-slate-900'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name={q.id}
                      checked={selected}
                      onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: idx }))}
                      className="mt-1 accent-blue-700"
                    />
                    <span className="text-sm leading-relaxed">{option}</span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <label
            htmlFor="demo-short-answer"
            className="block text-base font-medium text-slate-900 mb-3"
          >
            4. ข้อเสนอแนะหรือบันทึกเพิ่มเติม (ไม่บังคับ)
          </label>
          <textarea
            id="demo-short-answer"
            rows={3}
            value={shortAnswer}
            onChange={(e) => setShortAnswer(e.target.value)}
            placeholder="พิมพ์คำตอบเพื่อทดสอบการพิมพ์ภายในพื้นที่ข้อสอบ..."
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
          />
        </div>

        <div className="flex items-center justify-between pt-2 pb-12">
          <span className="text-xs text-slate-500">
            ตอบแล้ว {Object.keys(answers).length} / {SAMPLE_QUESTIONS.length} ข้อ
          </span>
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            ส่งคำตอบจำลอง
          </button>
        </div>
      </form>
    </div>
  );
}
