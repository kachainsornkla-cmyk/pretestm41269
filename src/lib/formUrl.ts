import { DEMO_FORM_SENTINEL } from '../types/exam';

export interface ParsedFormUrl {
  ok: boolean;
  embedUrl: string;
  isDemo: boolean;
  warning?: string;
  error?: string;
}

/**
 * Validates and normalizes Google Form URLs into iframe-ready embed URLs.
 * Rejects non-HTTPS protocols to prevent XSS/javascript: URI injection.
 */
export function normalizeGoogleFormUrl(rawInput: string): ParsedFormUrl {
  const trimmed = rawInput.trim();

  if (!trimmed || trimmed === DEMO_FORM_SENTINEL) {
    return {
      ok: true,
      embedUrl: DEMO_FORM_SENTINEL,
      isDemo: true,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      embedUrl: '',
      isDemo: false,
      error: 'รูปแบบ URL ไม่ถูกต้อง กรุณาวางลิงก์ที่ขึ้นต้นด้วย https://',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      embedUrl: '',
      isDemo: false,
      error: 'อนุญาตเฉพาะลิงก์ที่ปลอดภัย (https://) เท่านั้น',
    };
  }

  const hostname = parsed.hostname.toLowerCase();

  // Shortened forms.gle links send X-Frame-Options: DENY on redirect
  if (hostname === 'forms.gle') {
    return {
      ok: false,
      embedUrl: '',
      isDemo: false,
      error:
        'ลิงก์แบบย่อ forms.gle ไม่รองรับการฝังในหน้าจอสอบ กรุณาเปิดลิงก์นั้นในเบราว์เซอร์แล้วคัดลอก URL เต็มที่ขึ้นต้นด้วย https://docs.google.com/forms/d/e/.../viewform',
    };
  }

  if (hostname === 'docs.google.com' && parsed.pathname.includes('/forms/')) {
    let cleanPath = parsed.pathname;
    let warning: string | undefined;

    // Convert /edit link to /viewform automatically
    if (cleanPath.endsWith('/edit')) {
      cleanPath = cleanPath.replace(/\/edit$/, '/viewform');
      warning =
        'ตรวจพบลิงก์หน้าแก้ไข (/edit) ระบบแปลงเป็น /viewform?embedded=true ให้อัตโนมัติ (แนะนำให้ใช้ลิงก์ส่งแบบฟอร์มจากปุ่ม "ส่ง" ของ Google Form เพื่อความแม่นยำสูงสุด)';
    }

    parsed.pathname = cleanPath;
    parsed.searchParams.set('embedded', 'true');
    // Remove sharing-only parameters that are not needed in embedded mode
    parsed.searchParams.delete('usp');

    return {
      ok: true,
      embedUrl: parsed.toString(),
      isDemo: false,
      warning,
    };
  }

  // Allow other HTTPS embeddable quiz URLs (e.g., Microsoft Forms) with a gentle note
  return {
    ok: true,
    embedUrl: parsed.toString(),
    isDemo: false,
    warning:
      'URL นี้ไม่ใช่โดเมน docs.google.com/forms กรุณาทดสอบก่อนใช้งานจริงว่าเว็บไซต์ปลายทางอนุญาตให้แสดงผลในกรอบ iframe ได้',
  };
}

export function generateExamCode(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  let code = '';
  for (let i = 0; i < 3; i++) {
    code += letters[Math.floor(Math.random() * letters.length)];
  }
  for (let i = 0; i < 3; i++) {
    code += digits[Math.floor(Math.random() * digits.length)];
  }
  return code;
}
