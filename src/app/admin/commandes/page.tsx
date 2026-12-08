import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requirePagePermission, scopedCinemaId } from "@/lib/permissions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { adminInputClass } from "@/components/admin/form-feedback";
import { normalizeReference } from "@/lib/order-lookup";
import { toE164 } from "@/lib/phone";
import { cn, formatFcfa, formatTime } from "@/lib/utils";
import type { Prisma } from "@/generated/prisma/client";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 30;

const BOOKING_STATUS: Record<string, { label: string; tone: "success" | "danger" | "outline" | "neutral" }> = {
  PAID: { label: "Payee", tone: "success" },
  PENDING: { label: "En attente", tone: "outline" },
  CANCELLED: { label: "Annulee", tone: "danger" },
  EXPIRED: { label: "Expiree", tone: "neutral" },
  REFUNDED: { label: "Remboursee", tone: "danger" },
};

const PAYMENT_STATUS: Record<string, { label: string; tone: "success" | "danger" | "outline" | "neutral" }> = {
  INITIATED: { label: "Initie", tone: "outline" },
  PENDING: { label: "En attente", tone: "outline" },
  AMBIGUOUS: { label: "Indetermine", tone: "outline" },
  SUCCESS: { label: "Reussi", tone: "success" },
  FAILED: { label: "Echoue", tone: "danger" },
  EXPIRED: { label: "Expire", tone: "neutral" },
  REFUNDED: { label: "Rembourse", tone: "danger" },
};

const PROVIDERS: Record<string, string> = {
  AIRTEL_MONEY: "Airtel Money",
  MTN_MOMO: "MTN MoMo",
  CASH: "Especes",
  SUBSCRIPTION: "Abonnement",
};

function param(value: string | string[] | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

/** "12/08 14h05" : compact pour un tableau. */
function shortStamp(date: Date): string {
  const d = date.getDate().toString().padStart(2, "0");
  const m = (date.getMonth() + 1).toString().padStart(2, "0");
  return `${d}/${m} ${formatTime(date)}`;
}

/** Debut du jour pour une date "AAAA-MM-JJ" du champ de formulaire. */
function parseDay(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export default async function OrdersAdminPage({
  searchParams,
}: PageProps<"/admin/commandes">) {
  const access = await requirePagePermission("COMMANDES");
  const query = await searchParams;

  const view = param(query.vue) === "paiements" ? "paiements" : "commandes";
  const q = param(query.q);
  const status = param(query.statut);
  const cinemaParam = param(query.cinema);
  const from = parseDay(param(query.du));
  const toDay = parseDay(param(query.au));
  const page = Math.max(1, Number(param(query.page)) || 1);

  // Un manager rattache a un site ne voit que ce site.
  const lockedCinemaId =
    scopedCinemaId(access);
  const cinemaId = lockedCinemaId ?? (cinemaParam || null);

  const to = toDay ? new Date(toDay.getTime() + 86_400_000) : null;
  const createdAt =
    from || to ? { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } : undefined;

  // Recherche libre : reference, telephone, nom ou email du client.
  const search: Prisma.BookingWhereInput[] = [];
  if (q) {
    const reference = normalizeReference(q);
    if (reference) search.push({ reference });
    search.push({ reference: { contains: q.toUpperCase() } });
    search.push({ guestName: { contains: q, mode: "insensitive" } });
    search.push({ guestEmail: { contains: q, mode: "insensitive" } });
    const phone = q.replace(/[^\d+]/g, "");
    if (phone.length >= 6) {
      search.push({ guestPhone: { contains: phone.replace(/^\+?242/, "") } });
      try {
        search.push({ guestPhone: toE164(q) });
      } catch {
        // pas un numero complet : la recherche partielle suffit
      }
    }
  }

  const bookingWhere: Prisma.BookingWhereInput = {
    ...(status ? { status: status as "PAID" } : {}),
    ...(cinemaId ? { showtime: { cinemaId } } : {}),
    ...(createdAt ? { createdAt } : {}),
    ...(search.length > 0 ? { OR: search } : {}),
  };

  const paymentWhere: Prisma.PaymentWhereInput = {
    ...(status ? { status: status as "SUCCESS" } : {}),
    ...(createdAt ? { createdAt } : {}),
    booking: {
      ...(cinemaId ? { showtime: { cinemaId } } : {}),
      ...(search.length > 0 ? { OR: search } : {}),
    },
  };

  const [cinemas, bookings, bookingCount, paidSummary, payments, paymentCount] =
    await Promise.all([
      prisma.cinema.findMany({
        select: { id: true, name: true },
        orderBy: { sortOrder: "asc" },
      }),
      view === "commandes"
        ? prisma.booking.findMany({
            where: bookingWhere,
            include: {
              showtime: {
                include: {
                  movie: { select: { title: true } },
                  cinema: { select: { name: true } },
                },
              },
              _count: { select: { tickets: true, seatHolds: true } },
              productLines: { select: { quantity: true } },
              payments: {
                orderBy: { createdAt: "desc" },
                take: 1,
                select: { provider: true, status: true },
              },
            },
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * PAGE_SIZE,
            take: PAGE_SIZE,
          })
        : Promise.resolve([]),
      view === "commandes" ? prisma.booking.count({ where: bookingWhere }) : 0,
      prisma.booking.aggregate({
        where: { ...bookingWhere, status: "PAID" },
        _sum: { total: true, productsTotal: true },
        _count: { _all: true },
      }),
      view === "paiements"
        ? prisma.payment.findMany({
            where: paymentWhere,
            include: {
              booking: {
                select: {
                  reference: true,
                  guestName: true,
                  showtime: { select: { cinema: { select: { name: true } } } },
                },
              },
            },
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * PAGE_SIZE,
            take: PAGE_SIZE,
          })
        : Promise.resolve([]),
      view === "paiements" ? prisma.payment.count({ where: paymentWhere }) : 0,
    ]);

  const total = view === "commandes" ? bookingCount : paymentCount;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function href(overrides: Record<string, string>) {
    const params = new URLSearchParams();
    const base: Record<string, string> = {
      vue: view,
      q,
      statut: status,
      cinema: cinemaParam,
      du: param(query.du),
      au: param(query.au),
    };
    for (const [key, value] of Object.entries({ ...base, ...overrides })) {
      if (value) params.set(key, value);
    }
    return `/admin/commandes?${params.toString()}`;
  }

  const statusOptions = view === "commandes" ? BOOKING_STATUS : PAYMENT_STATUS;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl text-ink-50">Commandes et paiements</h1>
        <p className="mt-1 text-sm text-ink-300">
          Toutes les reservations et les tentatives de paiement Airtel et MTN.
        </p>
      </div>

      <div className="flex gap-1 rounded-xl border border-ink-700 bg-ink-900 p-1 text-sm sm:w-fit">
        {(["commandes", "paiements"] as const).map((v) => (
          <Link
            key={v}
            href={href({ vue: v, statut: "", page: "" })}
            className={cn(
              "flex-1 rounded-lg px-4 py-2 text-center transition-colors",
              view === v
                ? "bg-brand-500 font-semibold text-ink-950"
                : "text-ink-200 hover:bg-ink-800",
            )}
          >
            {v === "commandes" ? "Commandes" : "Paiements"}
          </Link>
        ))}
      </div>

      <form
        method="get"
        action="/admin/commandes"
        className="grid gap-3 rounded-xl border border-ink-700 bg-ink-900 p-4 sm:grid-cols-2 lg:grid-cols-6"
      >
        <input type="hidden" name="vue" value={view} />
        <input
          name="q"
          defaultValue={q}
          placeholder="Code, telephone, nom..."
          aria-label="Recherche"
          className={cn(adminInputClass, "lg:col-span-2")}
        />
        <select
          name="statut"
          defaultValue={status}
          aria-label="Statut"
          className={adminInputClass}
        >
          <option value="">Tous les statuts</option>
          {Object.entries(statusOptions).map(([value, s]) => (
            <option key={value} value={value}>
              {s.label}
            </option>
          ))}
        </select>
        {lockedCinemaId ? (
          <span className="flex items-center text-sm text-ink-300">
            {cinemas.find((c) => c.id === lockedCinemaId)?.name}
          </span>
        ) : (
          <select
            name="cinema"
            defaultValue={cinemaParam}
            aria-label="Cinema"
            className={adminInputClass}
          >
            <option value="">Tous les cinemas</option>
            {cinemas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
        <input
          type="date"
          name="du"
          defaultValue={param(query.du)}
          aria-label="Du"
          className={adminInputClass}
        />
        <div className="flex gap-2">
          <input
            type="date"
            name="au"
            defaultValue={param(query.au)}
            aria-label="Au"
            className={adminInputClass}
          />
          <Button type="submit" size="sm" className="h-auto">
            Filtrer
          </Button>
        </div>
      </form>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-ink-700 bg-ink-900 p-4">
          <p className="text-xs uppercase tracking-wider text-ink-400">Encaisse</p>
          <p className="mt-1 font-display text-2xl text-brand-400">
            {formatFcfa(paidSummary._sum.total ?? 0)}
          </p>
          <p className="text-xs text-ink-400">
            {paidSummary._count._all} commande{paidSummary._count._all > 1 ? "s" : ""} payee
            {paidSummary._count._all > 1 ? "s" : ""}
          </p>
        </div>
        <div className="rounded-xl border border-ink-700 bg-ink-900 p-4">
          <p className="text-xs uppercase tracking-wider text-ink-400">Dont produits</p>
          <p className="mt-1 font-display text-2xl text-ink-50">
            {formatFcfa(paidSummary._sum.productsTotal ?? 0)}
          </p>
        </div>
        <div className="rounded-xl border border-ink-700 bg-ink-900 p-4">
          <p className="text-xs uppercase tracking-wider text-ink-400">Resultats</p>
          <p className="mt-1 font-display text-2xl text-ink-50">{total}</p>
          <p className="text-xs text-ink-400">
            {view === "commandes" ? "commandes" : "paiements"} pour ces filtres
          </p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-ink-700">
        {view === "commandes" ? (
          <table className="w-full min-w-4xl text-sm">
            <thead className="bg-ink-850 text-left text-xs uppercase tracking-wider text-ink-400">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Cree le</th>
                <th className="px-4 py-3">Client</th>
                <th className="px-4 py-3">Seance</th>
                <th className="px-4 py-3">Contenu</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Paiement</th>
                <th className="px-4 py-3">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800 bg-ink-900">
              {bookings.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-ink-400">
                    Aucune commande pour ces filtres.
                  </td>
                </tr>
              )}
              {bookings.map((b) => {
                const seats = b._count.tickets || b._count.seatHolds;
                const items = b.productLines.reduce((n, l) => n + l.quantity, 0);
                const payment = b.payments[0];
                return (
                  <tr key={b.id}>
                    <td className="whitespace-nowrap px-4 py-3">
                      <Link
                        href={`/admin/controle?code=${b.reference}`}
                        className="font-mono font-semibold text-brand-400 hover:underline"
                      >
                        {b.reference}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink-300">
                      {shortStamp(b.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-ink-50">{b.guestName ?? "-"}</p>
                      <p className="text-xs text-ink-400">{b.guestPhone ?? ""}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="line-clamp-1 text-ink-50">{b.showtime.movie.title}</p>
                      <p className="text-xs text-ink-400">
                        {shortStamp(b.showtime.startsAt)} &middot; {b.showtime.cinema.name}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink-300">
                      {seats} place{seats > 1 ? "s" : ""}
                      {items > 0 && `, ${items} produit${items > 1 ? "s" : ""}`}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-ink-50">
                      {formatFcfa(b.total)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs">
                      {payment ? (
                        <>
                          <p className="text-ink-200">{PROVIDERS[payment.provider]}</p>
                          <p className="text-ink-400">
                            {PAYMENT_STATUS[payment.status]?.label ?? payment.status}
                          </p>
                        </>
                      ) : (
                        <span className="text-ink-400">Aucun</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={BOOKING_STATUS[b.status]?.tone ?? "outline"}>
                        {BOOKING_STATUS[b.status]?.label ?? b.status}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <table className="w-full min-w-4xl text-sm">
            <thead className="bg-ink-850 text-left text-xs uppercase tracking-wider text-ink-400">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Commande</th>
                <th className="px-4 py-3">Operateur</th>
                <th className="px-4 py-3">Numero payeur</th>
                <th className="px-4 py-3">Montant</th>
                <th className="px-4 py-3">Reference operateur</th>
                <th className="px-4 py-3">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800 bg-ink-900">
              {payments.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-ink-400">
                    Aucun paiement pour ces filtres.
                  </td>
                </tr>
              )}
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="whitespace-nowrap px-4 py-3 text-ink-300">
                    {shortStamp(p.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/controle?code=${p.booking.reference}`}
                      className="font-mono font-semibold text-brand-400 hover:underline"
                    >
                      {p.booking.reference}
                    </Link>
                    <p className="text-xs text-ink-400">
                      {p.booking.guestName ?? ""} &middot; {p.booking.showtime.cinema.name}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-ink-200">
                    {PROVIDERS[p.provider] ?? p.provider}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-ink-300">
                    {p.msisdn ?? "-"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-medium text-ink-50">
                    {formatFcfa(p.amount)}
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-400">
                    <p className="font-mono">{p.providerTxId ?? p.externalRef}</p>
                    {p.message && p.status !== "SUCCESS" && (
                      <p className="mt-0.5 text-danger">{p.message}</p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={PAYMENT_STATUS[p.status]?.tone ?? "outline"}>
                      {PAYMENT_STATUS[p.status]?.label ?? p.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {pageCount > 1 && (
        <div className="flex items-center justify-between text-sm text-ink-300">
          <span>
            Page {page} sur {pageCount}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link
                href={href({ page: String(page - 1) })}
                className="rounded-lg border border-ink-600 px-3 py-1.5 hover:border-brand-500"
              >
                Precedente
              </Link>
            )}
            {page < pageCount && (
              <Link
                href={href({ page: String(page + 1) })}
                className="rounded-lg border border-ink-600 px-3 py-1.5 hover:border-brand-500"
              >
                Suivante
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
