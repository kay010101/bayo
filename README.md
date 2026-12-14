# بايو (Bayo)

منصة متاجر لبيجات الإنستا بالعراق. كل متجر ياخذ رابط، والزبون يطلب بنفسه. الطلب يوصل جاهز على الواتساب، والدفع عند الاستلام أو إلكتروني عن طريق Wayl.

## التشغيل محلياً

```bash
npm install
# Postgres محلي أو Neon
echo 'DATABASE_URL=postgres://user:pass@host:5432/bayo' > .env.local
echo 'APP_SECRET=اكتب-سر-طويل-32-حرف-على-الأقل' >> .env.local
echo 'APP_URL=http://localhost:3000' >> .env.local
DATABASE_URL=... node scripts/migrate.mjs      # ينشئ الجداول
DATABASE_URL=... node scripts/seed-demo.mjs    # المتجر التجريبي /s/demo (دخول: 07700000000 / demo1234)
npm run dev
```

## البنية

| المسار | شنو بيه |
| --- | --- |
| `src/app/page.tsx` | صفحة الهبوط. الصور مولّدة بـ Magnific وموجودة بـ `public/landing` |
| `src/app/(auth)` | التسجيل والدخول برقم الموبايل |
| `src/app/dashboard` | لوحة التاجر: الرئيسية، المنتجات، الطلبات، الإعدادات |
| `src/app/s/[slug]` | واجهة المتجر: الرئيسية، صفحة المنتج، السلة، صفحة الطلب |
| `src/app/api/s/[slug]/order` | إنشاء الطلب. الأسعار تُحسب من قاعدة البيانات، مو من المتصفح |
| `src/app/api/wayl/webhook/[storeId]` | تحديث حالة الدفع من Wayl، مع التحقق من التوقيع |
| `src/app/api/upload`, `src/app/img/[id]` | رفع الصور (تتحول لـ WebP) وعرضها |
| `src/proxy.ts` | يفعّل الروابط الفرعية `store.ROOT_DOMAIN` لما تضبط `ROOT_DOMAIN` |
| `db/schema.sql` | الجداول |

## ملاحظات المرحلة التجريبية

- الصور محفوظة بقاعدة البيانات. للإنتاج انقلها لـ Cloudflare R2 من نفس مسار الرفع.
- توكن Wayl لكل متجر محفوظ مشفّر (AES-256-GCM بمفتاح من `APP_SECRET`).
- الدومين المدفوع: اضبط `ROOT_DOMAIN` وسجّل wildcard DNS، والـ proxy يتكفّل بالباقي.
