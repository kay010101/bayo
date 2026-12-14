// Creates the public demo store at /s/demo (login: 0770 000 0000 / demo1234).
// Usage: DATABASE_URL=postgres://... node scripts/seed-demo.mjs
import postgres from "postgres";
import sharp from "sharp";
import bcrypt from "bcryptjs";
import { readFileSync } from "node:fs";

const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
const GOVS = ["بغداد","البصرة","نينوى","أربيل","النجف","كربلاء","بابل","ذي قار","الأنبار","ديالى","كركوك","صلاح الدين","واسط","ميسان","القادسية","المثنى","دهوك","السليمانية"];

const [exists] = await sql`select id from stores where slug = 'demo'`;
if (exists && !process.argv.includes("--reset")) {
  // The demo shows off every language.
  await sql`update stores set languages = '{ar,ckb,bad,en}' where slug = 'demo' and languages = '{ar}'`;
  await sql`update stores set onboarded = true where slug = 'demo'`;
  console.log("demo store already exists");
  await sql.end();
  process.exit(0);
}
await sql`delete from stores where slug = 'demo'`;
const [store] = await sql`
  insert into stores (slug, name, tagline, theme, accent, whatsapp, instagram, trial_ends_at)
  values ('demo', 'لمسة ستور', 'ملابس وعطور وهدايا، توصيل لكل المحافظات', 'soft', '#4F2BF5', '9647700000000', 'lamsa.store', now() + interval '10 years')
  returning id`;
await sql`insert into users (store_id, name, phone, password_hash)
  values (${store.id}, 'لمسة ستور', '9647700000000', ${await bcrypt.hash("demo1234", 10)})
  on conflict (phone) do update set store_id = excluded.store_id`;
for (const g of GOVS) {
  await sql`insert into delivery_zones (store_id, governorate, fee) values (${store.id}, ${g}, ${g === "بغداد" ? 5000 : 7000})`;
}

const items = [
  ["abaya", "عباية سادة كريب", 45000, 55000, "ملابس", [{ name: "المقاس", values: ["S", "M", "L", "XL"] }], "قماش كريب ثقيل ما يكشف، قصة واسعة ومريحة."],
  ["hoodie", "هودي قطن أوفرسايز", 30000, null, "ملابس", [{ name: "المقاس", values: ["M", "L", "XL"] }, { name: "اللون", values: ["رمادي", "أسود"] }], "قطن 100%، وزن ثقيل للشتاء."],
  ["perfume", "عطر عود ليلي 100 مل", 40000, null, "عطور", [], "عود بلمسة عنبر، ثبات طويل."],
  ["sneakers", "حذاء جلد أبيض", 38000, 45000, "أحذية", [{ name: "القياس", values: ["40", "41", "42", "43", "44"] }], "جلد صناعي ناعم، نعل مريح للمشي."],
  ["handbag", "حقيبة كتف جلد", 52000, null, "حقائب", [], "جلد بني بحزام قابل للفصل."],
  ["necklace", "قلادة ذهب عيار 21", 210000, null, "إكسسوارات", [], "وزن 2.1 غرام تقريباً، ويا علبة هدية."],
  ["skincare", "مجموعة سيروم نضارة", 22000, 28000, "عناية", [], "ثلاث سيرومات وكريم ترطيب."],
  ["roses", "باقة ورد جوري", 25000, null, "هدايا", [{ name: "الحجم", values: ["صغير", "وسط", "كبير"] }], "توصيل بنفس اليوم داخل بغداد."],
  ["watch", "ساعة فضية بميناء أخضر", 65000, null, "إكسسوارات", [], "ستانلس ستيل، مقاومة للماء."],
  ["kleicha", "علبة كليجة بيتية", 18000, null, "حلويات", [{ name: "الحشوة", values: ["تمر", "جوز", "مشكل"] }], "كليجة طازة، علبة 1 كيلو."],
  ["baby", "طقم مواليد قطن", 27000, null, "أطفال", [{ name: "العمر", values: ["0-3 أشهر", "3-6 أشهر"] }], "خمس قطع بألوان هادئة."],
  ["earbuds", "سماعات لاسلكية", 35000, 42000, "إلكترونيات", [], "ويا كفر موبايل بنفس اللون."],
];

let sort = items.length;
for (const [file, name, price, compare, category, options, description] of items) {
  const buf = await sharp(readFileSync(new URL(`../public/landing/${file}.webp`, import.meta.url))).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
  const [img] = await sql`insert into images (store_id, data, width, height) values (${store.id}, ${buf.data}, ${buf.info.width}, ${buf.info.height}) returning id`;
  await sql`insert into products (store_id, name, price, compare_price, category, options, description, images, sort)
    values (${store.id}, ${name}, ${price}, ${compare}, ${category}, ${sql.json(options)}, ${description}, ${[img.id]}::uuid[], ${sort--})`;
}
console.log("demo store ready:", store.id);
await sql`update stores set languages = '{ar,ckb,bad,en}', onboarded = true where slug = 'demo'`;
await sql.end();
