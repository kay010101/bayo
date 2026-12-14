import type ar from "./ar";

const bad: typeof ar = {
  brand: "بایۆ",
  upload: { signIn: "بەری هەمی تشتان بچە ژوور", noFile: "چ وێنە نەگەهشتن", tooBig: "وێنە ژ 12 مێگا مەزنترە", unreadable: "مە نەشیا وێنەی بخوینین. وێنەکا JPG یان PNG تاقی بکە" },
  language: "زمان",
  chooseLanguage: "زمانی هەلبژێرە",
  mode: {
    label: "ڕووکار",
    system: "خۆکار ل دویف ئامیرێ",
    light: "ڕۆهن",
    dark: "شەڤ",
    switchTo: "ڕووکاری بگوهۆڕە، نوکە: {mode}",
  },
  currency: "د.ع",
  loading: "کێمەکێ بسەکنە…",
  madeWith: "ب بایۆ هاتیە دروستکرن",
  /** Keyed by the Arabic name stored in the database. */
  governorates: {
    "بغداد": "بەغدا",
    "البصرة": "بەسرا",
    "نينوى": "نەینەوا",
    "أربيل": "هەولێر",
    "النجف": "نەجەف",
    "كربلاء": "کەربەلا",
    "بابل": "بابل",
    "ذي قار": "زیقار",
    "الأنبار": "ئەنبار",
    "ديالى": "دیالە",
    "كركوك": "کەرکووک",
    "صلاح الدين": "سەلاحەدین",
    "واسط": "واست",
    "ميسان": "مەیسان",
    "القادسية": "قادسیە",
    "المثنى": "موسەننا",
    "دهوك": "دهۆک",
    "السليمانية": "سلێمانی",
  } as Record<string, string>,
  orderStatus: {
    new: "نوی",
    confirmed: "هاتە پشتڕاستکرن",
    shipped: "ل ڕێکێ یە",
    delivered: "گەهشت",
    cancelled: "هاتە بەتالکرن",
  } as Record<string, string>,
  paymentStatus: {
    unpaid: "پارەدان دەمێ وەرگرتنێ",
    pending: "چاڤەڕێیا پارەدانێ",
    paid: "پارە هاتیە دان",
    failed: "پارەدان سەرنەکەفت",
  } as Record<string, string>,
  plans: {
    trial: "تاقیکرن",
    basic: "بنەڕەتی",
    pro: "پرۆ",
  } as Record<string, string>,
};

export default bad;
