import type ar from "./ar";

const ckb: typeof ar = {
  brand: "بایۆ",
  upload: { signIn: "سەرەتا بچۆ ژوورەوە", noFile: "هیچ وێنەیەک نەگەیشت", tooBig: "وێنەکە لە 12 مێگا گەورەترە", unreadable: "نەمانتوانی وێنەکە بخوێنینەوە. وێنەی JPG یان PNG تاقی بکەرەوە" },
  language: "زمان",
  chooseLanguage: "زمان هەڵبژێرە",
  mode: {
    label: "ڕووکار",
    system: "خۆکار (بەپێی ئامێرەکە)",
    light: "ڕووناک",
    dark: "تاریک",
    switchTo: "ڕووکار ئێستا: {mode}. کرتە بکە بۆ: {next}",
  },
  skip: { products: "بازبدە بۆ بەرهەمەکان", content: "بازبدە بۆ ناوەڕۆک" },
  currency: "د.ع",
  loading: "تۆزێک چاوەڕێ…",
  madeWith: "بە بایۆ دروستکراوە",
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
    "صلاح الدين": "سەڵاحەدین",
    "واسط": "واست",
    "ميسان": "مەیسان",
    "القادسية": "قادسیە",
    "المثنى": "موسەننا",
    "دهوك": "دهۆک",
    "السليمانية": "سلێمانی",
  } as Record<string, string>,
  orderStatus: {
    new: "نوێ",
    confirmed: "پشتڕاستکراوە",
    shipped: "لە ڕێگایە",
    delivered: "گەیەندرا",
    cancelled: "هەڵوەشاوە",
  } as Record<string, string>,
  paymentStatus: {
    unpaid: "پارەدان لە کاتی وەرگرتن",
    pending: "چاوەڕێی پارەدان",
    paid: "پارەدراوە",
    failed: "پارەدان سەرنەکەوت",
  } as Record<string, string>,
  plans: {
    trial: "تاقیکردنەوە",
    basic: "بنەڕەتی",
    pro: "پرۆ",
  } as Record<string, string>,
};

export default ckb;
