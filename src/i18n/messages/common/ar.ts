// Arabic (Iraqi) is the source of truth: every other language file must have exactly these keys.
const ar = {
  brand: "بايو",
  upload: { signIn: "سجّل دخولك أول", noFile: "ما وصلت صورة", tooBig: "الصورة أكبر من 12 ميغا", unreadable: "ما قدرنا نقرأ الصورة. جرّب صورة JPG أو PNG" },
  language: "اللغة",
  chooseLanguage: "اختار اللغة",
  mode: {
    label: "المظهر",
    system: "تلقائي (حسب الجهاز)",
    light: "فاتح",
    dark: "داكن",
    switchTo: "المظهر هسه: {mode}. دوس حتى يصير: {next}",
  },
  /** Store pages: first link for keyboard users. */
  skip: { products: "تخطَّ إلى المنتجات", content: "تخطَّ إلى المحتوى" },
  currency: "د.ع",
  loading: "لحظة…",
  madeWith: "مسوّى بـ بايو",
  /** Keyed by the Arabic name stored in the database. */
  governorates: {
    "بغداد": "بغداد",
    "البصرة": "البصرة",
    "نينوى": "نينوى",
    "أربيل": "أربيل",
    "النجف": "النجف",
    "كربلاء": "كربلاء",
    "بابل": "بابل",
    "ذي قار": "ذي قار",
    "الأنبار": "الأنبار",
    "ديالى": "ديالى",
    "كركوك": "كركوك",
    "صلاح الدين": "صلاح الدين",
    "واسط": "واسط",
    "ميسان": "ميسان",
    "القادسية": "القادسية",
    "المثنى": "المثنى",
    "دهوك": "دهوك",
    "السليمانية": "السليمانية",
  } as Record<string, string>,
  orderStatus: {
    new: "جديد",
    confirmed: "تم التأكيد",
    shipped: "بالطريق",
    delivered: "وصل",
    cancelled: "ملغي",
  } as Record<string, string>,
  paymentStatus: {
    unpaid: "الدفع عند الاستلام",
    pending: "بانتظار الدفع",
    paid: "مدفوع",
    failed: "فشل الدفع",
  } as Record<string, string>,
  plans: {
    trial: "تجربة",
    basic: "الأساسية",
    pro: "الاحترافية",
  } as Record<string, string>,
};

export default ar;
