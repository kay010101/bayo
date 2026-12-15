import type ar from "./ar";

const bad: typeof ar = {
  brand: "بایۆ",
  upload: { signIn: "پێشیێ بچە ژوور", noFile: "چ وێنە نەگەهشتن", tooBig: "وێنە ژ 12 مێگا مەزنترە", unreadable: "مە نەشیا وێنەی بخوینین. وێنەیەکێ JPG یان PNG تاقی بکە" },
  language: "زمان",
  chooseLanguage: "زمانی هەلبژێرە",
  mode: {
    label: "ڕووکار",
    system: "خۆکار (ل دویف ئامیرێ تە)",
    light: "ڕۆهن",
    dark: "تاری",
    switchTo: "ڕووکار نوکە: {mode}. کرتێ بکە بۆ: {next}",
  },
  skip: { products: "باز بدە بۆ بەرهەمان", content: "باز بدە بۆ ناڤەڕۆکێ" },
  currency: "د.ع",
  loading: "کێمەکێ بسەکنە…",
  madeWith: "ب بایۆ هاتیە دروستکرن",
  /** Keyed by the Arabic name stored in the database. */
  governorates: {
    "بغداد": "بەغدا",
    "البصرة": "بەسرە",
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
    confirmed: "پشتڕاستکری",
    shipped: "ل ڕێکێیە",
    delivered: "گەهشتیە",
    cancelled: "بەتالکری",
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
