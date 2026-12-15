import type ar from "./ar";

const en: typeof ar = {
  brand: "Bayo",
  upload: { signIn: "Please sign in first", noFile: "No image received", tooBig: "The image is larger than 12 MB", unreadable: "We couldn't read that image. Try a JPG or PNG" },
  language: "Language",
  chooseLanguage: "Choose language",
  mode: {
    label: "Appearance",
    system: "Auto (match device)",
    light: "Light",
    dark: "Dark",
    switchTo: "Appearance: {mode}. Press for: {next}",
  },
  skip: { products: "Skip to products", content: "Skip to content" },
  currency: "IQD",
  loading: "One moment…",
  madeWith: "Made with Bayo",
  /** Keyed by the Arabic name stored in the database. */
  governorates: {
    "بغداد": "Baghdad",
    "البصرة": "Basra",
    "نينوى": "Nineveh",
    "أربيل": "Erbil",
    "النجف": "Najaf",
    "كربلاء": "Karbala",
    "بابل": "Babylon",
    "ذي قار": "Dhi Qar",
    "الأنبار": "Anbar",
    "ديالى": "Diyala",
    "كركوك": "Kirkuk",
    "صلاح الدين": "Salah al-Din",
    "واسط": "Wasit",
    "ميسان": "Maysan",
    "القادسية": "Al-Qadisiyah",
    "المثنى": "Muthanna",
    "دهوك": "Duhok",
    "السليمانية": "Sulaymaniyah",
  } as Record<string, string>,
  orderStatus: {
    new: "New",
    confirmed: "Confirmed",
    shipped: "On the way",
    delivered: "Delivered",
    cancelled: "Cancelled",
  } as Record<string, string>,
  paymentStatus: {
    unpaid: "Cash on delivery",
    pending: "Awaiting payment",
    paid: "Paid",
    failed: "Payment failed",
  } as Record<string, string>,
  plans: {
    trial: "Trial",
    basic: "Basic",
    pro: "Pro",
  } as Record<string, string>,
};

export default en;
