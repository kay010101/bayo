// Arabic (Iraqi) is the source of truth: every other language file must have exactly these keys.
const ar = {
  meta: {
    brand: "بايو",
    login: "تسجيل الدخول",
    signup: "افتح متجرك",
  },
  /** The dark panel beside the forms. */
  side: {
    bubbles: ["بكم؟", "بكم القياس L؟", "يوصل للنجف؟"],
    pitch: "الأسعار والمقاسات بالمتجر، والطلب يوصلك جاهز.",
    price: "من {price} بالشهر",
  },
  phone: "رقم الواتساب",
  password: "كلمة السر",
  login: {
    title: "أهلاً بيك",
    sub: "سجّل دخولك حتى تدير متجرك.",
    submit: "دخول",
    pending: "ندخّلك…",
    noStore: "ما عندك متجر؟",
    openFree: "افتح متجرك ببلاش",
  },
  signup: {
    title: "افتح متجرك",
    sub: "{days} يوم تجربة بكل المزايا. ما نطلب بطاقة.",
    name: "اسم المتجر",
    namePlaceholder: "مثلاً: لمسة ستور",
    slug: "رابط متجرك",
    slugHelp: "حروف إنكليزية وأرقام. هذا الرابط اللي تحطه بالبايو.",
    phoneHelp: "الطلبات توصلك على هذا الرقم، وبيه تسجّل دخولك.",
    passwordHelp: "6 أحرف أو أكثر.",
    submit: "افتح متجري",
    pending: "نجهّز متجرك…",
    haveAccount: "عندك حساب؟",
    login: "سجّل دخول",
    closedTitle: "التسجيل متوقف مؤقتاً",
    closedText: "نرجع نفتحه قريب. إذا عندك متجر من قبل، تگدر تسجّل دخول.",
  },
  errors: {
    signupsClosed: "التسجيل متوقف مؤقتاً. جرّب بعدين",
    name: "اكتب اسم متجرك",
    slugFormat: "الرابط لازم يكون 3 إلى 30 حرف إنكليزي صغير أو رقم، ويقبل الشَرطة (-) بالنص",
    slugReserved: "هذا الرابط محجوز. جرّب اسم ثاني",
    slugTaken: "هذا الرابط مستخدم. جرّب اسم ثاني",
    phone: "رقم الموبايل لازم يكون عراقي، مثل 0770 123 4567",
    phoneTaken: "هذا الرقم عنده حساب. سجّل دخول بدل التسجيل",
    passwordShort: "كلمة السر لازم تكون 6 أحرف أو أكثر",
    loginPhone: "اكتب رقم موبايل عراقي صحيح",
    loginWrong: "الرقم أو كلمة السر غلط. تأكد منهم وجرّب مرة ثانية",
    loginLocked: "محاولات كثيرة. انتظر ربع ساعة وجرّب مرة ثانية",
    staffLocked: "باقة المتجر الحالية ما تسمح بحسابك. اطلب من صاحب المتجر يرقّي الباقة",
  },
};

export default ar;
