import Link from "next/link";
import { notFound } from "next/navigation";
import { AUDIT_LABEL } from "@/lib/admin";
import { sql, type Order, type Store } from "@/lib/db";
import { displayPhone, iqd, ORDER_STATUS } from "@/lib/iraq";
import { getSettings, PLANS, storeAccess } from "@/lib/platform";
import { extendTrial, impersonate, suspendStore, unsuspendStore } from "../../../actions";
import { DeleteStoreForm, NoteForm, PaymentForm, ResetPasswordForm, SlugForm } from "../../../forms";
import { fmtDate, fmtDateTime, num, StoreBadge } from "../../../ui";

const METHOD: Record<string, string> = { zaincash: "زين كاش", qi: "كي كارد", asiahawala: "آسيا حوالة", cash: "كاش", wayl: "وايل", transfer: "تحويل بنكي" };

function Section({ title, children, id }: { title: string; children: React.ReactNode; id?: string }) {
  return (
    <section aria-labelledby={id} className="panel p-5 md:p-6">
      <h2 id={id} className="text-lg font-bold">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default async function StoreDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [store] = await sql<(Store & { phone: string | null; owner: string | null; owner_since: Date | null })[]>`
    select s.*, u.phone, u.name as owner, u.created_at as owner_since
    from stores s left join users u on u.store_id = s.id where s.id = ${id} limit 1`;
  if (!store) notFound();

  const [settings, [stats], orders, payments, log] = await Promise.all([
    getSettings(),
    sql<{ products: number; visible: number; orders: number; gmv: number; d30: number }[]>`
      select (select count(*)::int from products where store_id = ${id}) as products,
             (select count(*)::int from products where store_id = ${id} and is_visible) as visible,
             (select count(*)::int from orders where store_id = ${id}) as orders,
             (select coalesce(sum(total), 0)::bigint from orders where store_id = ${id} and status <> 'cancelled') as gmv,
             (select count(*)::int from orders where store_id = ${id} and created_at > now() - interval '30 days') as d30`,
    sql<Order[]>`select * from orders where store_id = ${id} order by created_at desc limit 8`,
    sql<{ id: string; plan: string; months: number; amount: number; method: string; note: string; paid_at: Date; admin: string | null }[]>`
      select p.*, a.name as admin from subscription_payments p left join admins a on a.id = p.admin_id
      where p.store_id = ${id} order by p.paid_at desc`,
    sql<{ id: string; action: string; detail: Record<string, unknown>; created_at: Date; admin: string | null }[]>`
      select l.id, l.action, l.detail, l.created_at, a.name as admin from admin_audit l left join admins a on a.id = l.admin_id
      where l.target_type = 'store' and l.target_id = ${id} order by l.created_at desc limit 15`,
  ]);
  const access = storeAccess(store);
  const endsAt = store.plan === "trial" ? store.trial_ends_at : store.plan_ends_at;

  return (
    <div className="grid gap-6">
      <nav aria-label="مسار">
        <Link href="/admin/stores" className="text-sm text-muted hover:text-ink">← المتاجر</Link>
      </nav>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold">{store.name}</h1>
            <StoreBadge store={store} />
          </div>
          <p className="text-muted mt-1">
            <span dir="ltr">/s/{store.slug}</span> · انضم {fmtDate.format(new Date(store.created_at))}
          </p>
          {access.state === "suspended" && store.suspended_reason && (
            <p className="mt-2 text-sm text-bad">سبب الإيقاف: {store.suspended_reason}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/s/${store.slug}`} target="_blank" rel="noopener" className="btn btn-sm btn-ghost">افتح المتجر</a>
          <form action={impersonate}>
            <input type="hidden" name="storeId" value={store.id} />
            <button className="btn btn-sm btn-primary">ادخل لوحته</button>
          </form>
        </div>
      </header>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="panel p-5">
          <p className="text-sm text-muted">صاحب المتجر</p>
          <p className="mt-1 font-semibold">{store.owner ?? "—"}</p>
          {store.phone && (
            <p className="mt-1 flex items-center gap-3 text-sm">
              <span dir="ltr">{displayPhone(store.phone)}</span>
              <a href={`https://wa.me/${store.phone}`} target="_blank" rel="noopener" className="text-bayo font-medium hover:underline underline-offset-4">واتساب</a>
            </p>
          )}
          {store.instagram && <p className="mt-1 text-sm text-muted" dir="ltr" style={{ textAlign: "right" }}>@{store.instagram}</p>}
        </div>
        <div className="panel p-5">
          <p className="text-sm text-muted">الاشتراك</p>
          <p className="mt-1 font-semibold">{PLANS[store.plan] ?? store.plan}</p>
          <p className="mt-1 text-sm text-muted">{endsAt ? `ينتهي ${fmtDate.format(new Date(endsAt))}` : "بدون تاريخ انتهاء"}</p>
        </div>
        <div className="panel p-5">
          <p className="text-sm text-muted">النشاط</p>
          <p className="mt-1 font-semibold">{num(stats.orders)} طلب · {iqd(Number(stats.gmv))}</p>
          <p className="mt-1 text-sm text-muted">{num(stats.d30)} طلب بآخر 30 يوم · {num(stats.visible)} من {num(stats.products)} منتج ظاهر</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <div className="grid gap-6">
          <Section title="سجّل دفعة اشتراك" id="pay">
            <p className="text-sm text-muted mb-4">
              لما التاجر يدفعلك، سجّل الدفعة هنا. الاشتراك يتمدد من تاريخ انتهائه، أو من اليوم إذا كان منتهي.
            </p>
            <PaymentForm storeId={store.id} plan={store.plan} prices={{ basic: settings.price_basic, pro: settings.price_pro }} />
          </Section>

          <Section title="تمديد التجربة" id="trial">
            <p className="text-sm text-muted mb-3">يرجّع المتجر لباقة التجربة ويضيف أيام من تاريخ الانتهاء أو من اليوم.</p>
            <div className="flex flex-wrap gap-2">
              {[3, 7, 14, 30].map((d) => (
                <form key={d} action={extendTrial}>
                  <input type="hidden" name="storeId" value={store.id} />
                  <input type="hidden" name="days" value={d} />
                  <button className="btn btn-sm btn-ghost">+{d} يوم</button>
                </form>
              ))}
            </div>
          </Section>

          <Section title="إيقاف المتجر" id="suspend">
            {store.status === "suspended" ? (
              <form action={unsuspendStore} className="grid gap-3">
                <input type="hidden" name="storeId" value={store.id} />
                <p className="text-sm text-muted">المتجر موقوف هسه، وزباينه يشوفون صفحة «المتجر متوقف».</p>
                <button className="btn btn-sm btn-primary justify-self-start">رجّع المتجر يشتغل</button>
              </form>
            ) : (
              <form action={suspendStore} className="grid gap-3">
                <input type="hidden" name="storeId" value={store.id} />
                <p className="text-sm text-muted">يسد المتجر على الزباين ويوقف الطلبات. التاجر يگدر يفوت للوحته ويشوف السبب.</p>
                <input name="reason" className="input" placeholder="السبب (يشوفه التاجر)، مثلاً: بضاعة مخالفة" maxLength={200} />
                <button className="btn btn-sm justify-self-start bg-bad text-white hover:opacity-90">أوقف المتجر</button>
              </form>
            )}
          </Section>
        </div>

        <div className="grid gap-6">
          <Section title="آخر الطلبات" id="orders">
            {orders.length === 0 ? (
              <p className="text-sm text-muted">ما وصله طلب بعد.</p>
            ) : (
              <ul className="divide-y divide-line -my-2">
                {orders.map((o) => (
                  <li key={o.id} className="py-2.5 flex items-center gap-3 text-sm">
                    <span className="font-medium" dir="ltr">{o.ref}</span>
                    <span className="text-muted truncate">{o.customer_name} · {o.governorate}</span>
                    <span className="ms-auto whitespace-nowrap">{iqd(o.total)}</span>
                    <span className="text-xs text-muted whitespace-nowrap">{ORDER_STATUS[o.status] ?? o.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="دفعات الاشتراك" id="payments">
            {payments.length === 0 ? (
              <p className="text-sm text-muted">ماكو دفعات مسجلة.</p>
            ) : (
              <ul className="divide-y divide-line -my-2">
                {payments.map((p) => (
                  <li key={p.id} className="py-2.5 text-sm flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-medium">{iqd(p.amount)}</span>
                    <span className="text-muted">{PLANS[p.plan]} · {p.months} شهر · {METHOD[p.method] ?? p.method}</span>
                    <span className="ms-auto text-xs text-muted">{fmtDate.format(new Date(p.paid_at))}{p.admin ? ` · ${p.admin}` : ""}</span>
                    {p.note && <span className="w-full text-xs text-muted">{p.note}</span>}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="ملاحظات ورابط" id="notes">
            <div className="grid gap-5">
              <NoteForm storeId={store.id} note={store.admin_note} />
              <SlugForm storeId={store.id} slug={store.slug} />
            </div>
          </Section>

          <Section title="كلمة سر التاجر" id="pw">
            <ResetPasswordForm storeId={store.id} />
          </Section>

          <Section title="سجل هذا المتجر" id="log">
            {log.length === 0 ? (
              <p className="text-sm text-muted">ماكو تغييرات من الأدمن.</p>
            ) : (
              <ul className="grid gap-2 text-sm">
                {log.map((l) => (
                  <li key={l.id} className="flex flex-wrap gap-x-2">
                    <span className="font-medium">{l.admin ?? "—"}</span>
                    <span>{AUDIT_LABEL[l.action] ?? l.action}</span>
                    <span className="ms-auto text-xs text-muted">{fmtDateTime.format(new Date(l.created_at))}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>

      <section aria-labelledby="danger" className="panel p-5 md:p-6 ring-1 ring-bad/30">
        <h2 id="danger" className="text-lg font-bold text-bad">حذف المتجر</h2>
        <div className="mt-3 max-w-xl">
          <DeleteStoreForm storeId={store.id} slug={store.slug} />
        </div>
      </section>
    </div>
  );
}
