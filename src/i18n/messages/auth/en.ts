import type ar from "./ar";

const en: typeof ar = {
  meta: {
    brand: "Bayo",
    login: "Log in",
    signup: "Open your store",
  },
  side: {
    bubbles: ["How much?", "Price for size L?", "Do you deliver to Najaf?"],
    pitch: "Prices and sizes live in your store. Orders reach you ready to go.",
    price: "From {price} a month",
  },
  phone: "WhatsApp number",
  password: "Password",
  login: {
    title: "Welcome back",
    sub: "Log in to manage your store.",
    submit: "Log in",
    pending: "Logging you in…",
    noStore: "No store yet?",
    openFree: "Open your store for free",
  },
  signup: {
    title: "Open your store",
    sub: "{days}-day trial with every feature. No card needed.",
    name: "Store name",
    namePlaceholder: "e.g. Lamsa Store",
    slug: "Your store link",
    slugHelp: "English letters and numbers. This is the link you put in your bio.",
    phoneHelp: "Orders come to this number, and you log in with it.",
    passwordHelp: "6 characters or more.",
    submit: "Open my store",
    pending: "Setting up your store…",
    haveAccount: "Already have an account?",
    login: "Log in",
    closedTitle: "Sign-ups are paused for now",
    closedText: "We'll open them again soon. If you already have a store, you can log in.",
  },
  errors: {
    signupsClosed: "Sign-ups are paused for now. Try again later",
    name: "Enter your store name",
    slugFormat: "The link must be 3 to 30 lowercase English letters or numbers, with dashes (-) allowed in the middle",
    slugReserved: "This link is reserved. Try another name",
    slugTaken: "This link is taken. Try another name",
    phone: "The phone number must be Iraqi, like 0770 123 4567",
    phoneTaken: "This number already has an account. Log in instead",
    passwordShort: "The password must be 6 characters or more",
    loginPhone: "Enter a valid Iraqi phone number",
    loginWrong: "Wrong number or password. Check them and try again",
    loginLocked: "Too many attempts. Wait 15 minutes and try again",
    staffLocked: "The store's current plan doesn't include your login. Ask the store owner to upgrade",
  },
};

export default en;
