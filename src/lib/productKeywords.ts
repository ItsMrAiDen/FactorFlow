import { normalizeDigits } from './format';

/** Product/supplier words that point to the cosmetics & personal-care department. */
export const COSMETICS_KEYWORDS = [
  'آرایش',
  'آرایشی',
  'بهداشت',
  'بهداشتی',
  'مراقبت پوست',
  'پوست',
  'شامپو',
  'نرمکننده',
  'کرم',
  'ضدآفتاب',
  'ضد آفتاب',
  'عطر',
  'ادکلن',
  'رژ لب',
  'رژلب',
  'رژگونه',
  'خط چشم',
  'ریمل',
  'لوسیون',
  'تونر',
  'سرم',
  'ماسک صورت',
  'ماسک مو',
  'ماسک',
  'پاککننده',
  'ژل شستشو',
  'ژل',
  'شوینده صورت',
  'صابون',
  'اسکراب',
  'بالم لب',
  'دستمال مرطوب',
  'پد پنبهای',
  'پنبه',
  'پوشک',
  'مسواک',
  'خمیردندان',
  'دئودورانت',
  'وکس',
  'تینت',
  'کانسیلر',
  'پودر صورت',
  'کرم پودر',
  'پالت آرایشی',
  'برس آرایشی',
];

/** Product words that point to the medicine & pharmaceutical department. */
export const MEDICINE_KEYWORDS = [
  'دارو',
  'دارویی',
  'قرص',
  'کپسول',
  'شربت',
  'آمپول',
  'ویال',
  'سرم نمکی',
  'سرم تراپی',
  'آنتیبیوتیک',
  'آنتی بیوتیک',
  'مسکن',
  'قطره',
  'پماد',
  'بانداژ',
  'گاز استریل',
  'سرنگ',
  'انسولین',
  'مکمل',
  'ویتامین',
  'تجهیزات پزشکی',
  'پخش دارو',
  'داروخانه',
  'نسخه',
  'آزیترومایسین',
  'آموکسیسیلین',
  'ایبوپروفن',
  'استامینوفن',
  'متفورمین',
  'امپرازول',
  'ستیریزین',
  'سفتریاکسون',
  'مترونیدازول',
  'لوزارتان',
  'آتورواستاتین',
  'هیدروکورتیزون',
  'دیکلوفناک',
  'استیلسیستئین',
  'سرفه',
  'گلوکومتر',
  'نوار تست',
];

/** Lower-cases and unifies Persian/Arabic letters, digits and punctuation for matching. */
export function normalizeForMatch(input: string): string {
  return normalizeDigits(input)
    .replace(/[يىئ]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[ۀة]/g, 'ه')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/[\u200c\u200e\u200f]/g, ' ')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const NOISE_LINE_RE =
  /(سلام|وقت\s*بخیر|روز\s*بخیر|صبح\s*بخیر|تشکر|ممنون|سپاس|واریز|پرداخت|کارت\s*به\s*کارت|شبا|حساب|بانک|آدرس|تلفن|موبایل|پیامک|ارسال|پیک|مرسوله|رهگیری|کد\s*پیگیری|جمع\s*کل|مبلغ|تومان|ریال|تاریخ|شماره\s*فاکتور|فاکتور|صورتحساب|لغو|تخفیف|مالیات|عوارض|خرید\s*شما|سفارش\s*شما)/i;

/** Lines that start with a known field label (supplier, date, total, ...) are not product lines. */
const LABEL_LINE_RE =
  /^\s*(?:فروشنده|تأمین\s*کننده|تامین\s*کننده|شرکت(?:\s*\/\s*شخص)?|نام|آدرس|تلفن|موبایل|شماره|تاریخ|اقلام|محصولات|کالاها|یادداشت|توضیحات|مبلغ|جمع|تخفیف|مالیات|عوارض|جهت|نوع)\s*[:：]/;

const QUANTITY_RE =
  /\d+\s*(?:عدد|بسته|جعبه|جلد|شیشه|قوطی|تایی|دست|حلقه|ورق|کیلو|گرم|تا|بطری|کارتن|شانه|تاپ)(?=\s|$|[،,.)])|(?:^|\s)(?:عدد|بسته|جعبه|جلد|شیشه|قوطی|تایی|تعداد)(?=\s|$|[،,.)])/;

/**
 * Best-effort detection of product lines in cluttered text where the items are
 * not behind a label such as "اقلام:". Returns a Persian, comma-separated
 * summary (empty string when nothing looks like a product line).
 */
export function guessProductLines(raw: string, companyName = ''): string {
  const keywords = [...MEDICINE_KEYWORDS, ...COSMETICS_KEYWORDS]
    .map(normalizeForMatch)
    .filter((k) => k.length >= 3 && !k.includes(' '));
  const supplierCompact = normalizeForMatch(companyName).replace(/\s+/g, '');
  const lines = normalizeDigits(raw)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/^[\s\-–—•*·▪◦]+/, '').trim())
    .filter((l) => l.length >= 6 && l.length <= 160);

  const picked: string[] = [];
  for (const line of lines) {
    if (LABEL_LINE_RE.test(line) || NOISE_LINE_RE.test(line)) continue;
    const normLine = normalizeForMatch(line);
    const compactLine = normLine.replace(/\s+/g, '');
    if (supplierCompact.length >= 4 && compactLine.includes(supplierCompact)) continue;
    // Lines naming the supplier/distributor are headers, not purchased products.
    if (/(^|\s)(فروشنده|تأمین|تامین|شرکت|موسسه|مؤسسه|پخش|بازرگانی|تجارت)(\s|$)/.test(normLine)) continue;
    // Phone numbers, invoice codes and similar digit-heavy lines are noise.
    if (/^[+\d\s\-()]{7,}$/.test(line)) continue;
    const hasKeyword = keywords.some((k) => normLine.includes(k));
    const hasQuantity = QUANTITY_RE.test(line);
    if (hasKeyword || (hasQuantity && /\d/.test(line))) {
      picked.push(line.replace(/[،,;؛]+$/, ''));
    }
    if (picked.length >= 5) break;
  }
  const joined = picked.join('، ').slice(0, 1000);
  return joined.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
}
