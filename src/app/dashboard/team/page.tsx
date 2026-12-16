import type { Metadata } from "next";
import Link from "next/link";
import { f, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { requireOwner } from "@/lib/auth";
import { sql } from "@/lib/db";
import { displayPhone } from "@/lib/iraq";
import { planFeatures } from "@/lib/plan";
import { AddStaffForm, MemberActions } from "./TeamParts";
import { Avatar, Badge, CARD, H2, Notice, PageHeader } from "../_ui/kit";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.dashboard.team.title };
}

type Member = { id: string; name: string; phone: string; role: string };

export default async function Team() {
  const { store, session } = await requireOwner();
  const { m, locale } = await getI18n();
  const t = m.dashboard.team;
  const seats = planFeatures(store).staffSeats;
  const members = await sql<Member[]>`
    select id, name, phone, role from users where store_id = ${store.id}
    order by (role = 'staff'), created_at, id`;
  const staff = members.filter((u) => u.role === "staff");
  const loginUrl = `${(process.env.APP_URL ?? "").replace(/\/+$/, "")}/login`;

  return (
    <div className="grid gap-6">
      <PageHeader title={t.title} sub={t.sub} back={{ href: "/dashboard/settings", label: m.merchant.settings.title }} />

      <section aria-labelledby="team-members" className={CARD}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="team-members" className={H2}>{t.members}</h2>
          {seats > 0 && (
            <Badge tone="neutral" className="tabular-nums">
              {f(t.seats, { used: num(Math.min(staff.length, seats), locale), total: num(seats, locale) })}
            </Badge>
          )}
        </div>
        <p className="text-sm text-muted mt-1">{t.can}</p>

        {staff.length > seats && (
          <Notice tone="warn" role="note" className="mt-4">
            {f(t.overLimit, { total: num(seats, locale) })}
          </Notice>
        )}

        <ul className="mt-5 grid gap-3">
          {members.map((u) => {
            const isStaff = u.role === "staff";
            // Staff past the plan's seats (after a downgrade) can't sign in: show them dimmed.
            const locked = isStaff && staff.indexOf(u) >= seats;
            return (
              <li key={u.id} className="rounded-[20px] border border-line bg-surface p-4 grid gap-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <Avatar name={u.name} solid={!isStaff} dim={locked} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold truncate">
                      {u.name}
                      {u.id === session.uid && <span className="text-muted font-normal"> · {t.you}</span>}
                    </p>
                    <p className="text-sm text-muted tabular-nums">
                      <span dir="ltr">{displayPhone(u.phone)}</span>
                    </p>
                  </div>
                  <Badge tone={isStaff ? "neutral" : "info"}>{isStaff ? t.staff : t.owner}</Badge>
                </div>
                {isStaff && (
                  <MemberActions id={u.id} name={u.name} storeName={store.name} loginUrl={loginUrl} />
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {seats <= 0 ? (
        <section aria-labelledby="team-upgrade" className={`${CARD} grid gap-3 justify-items-start`}>
          <span className="tag tag-flat text-sm">{m.common.plans.pro}</span>
          <h2 id="team-upgrade" className={H2}>{t.upgrade.title}</h2>
          <p className="text-muted">{f(t.upgrade.body, { n: num(planFeatures({ plan: "pro" }).staffSeats, locale) })}</p>
          <Link href="/dashboard/billing?plan=pro" className="btn btn-primary max-sm:w-full mt-1">
            {t.upgrade.cta}
          </Link>
        </section>
      ) : staff.length >= seats ? (
        <p className={`${CARD} text-muted`}>{f(t.full, { total: num(seats, locale) })}</p>
      ) : (
        <AddStaffForm storeName={store.name} loginUrl={loginUrl} />
      )}
    </div>
  );
}
