import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { canActOnCinema, requirePagePermission } from "@/lib/permissions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { adminInputClass } from "@/components/admin/form-feedback";
import { entryWindow, resolveOrderCode } from "@/lib/order-lookup";
import { formatDayLong, formatFcfa, formatTime } from "@/lib/utils";
import { admitTickets, deliverProducts } from "./actions";

export const dynamic = "force-dynamic";

const BOOKING_STATUS: Record<string, { label: string; tone: "success" | "danger" | "outline" }> = {
  PAID: { label: "Payee", tone: "success" },
  PENDING: { label: "En attente de paiement", tone: "outline" },
  CANCELLED: { label: "Annulee", tone: "danger" },
  EXPIRED: { label: "Expiree", tone: "danger" },
  REFUNDED: { label: "Remboursee", tone: "danger" },
};

const TICKET_STATUS: Record<string, { label: string; tone: "success" | "danger" | "outline" | "neutral" }> = {
  VALID: { label: "Pas encore entre", tone: "outline" },
  SCANNED: { label: "Entre", tone: "success" },
  CANCELLED: { label: "Annule", tone: "danger" },
  REFUNDED: { label: "Rembourse", tone: "danger" },
};

function stamp(date: Date): string {
  return `${formatDayLong(date)} a ${formatTime(date)}`;
}

function param(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

export default async function ControlPage({
  searchParams,
}: PageProps<"/admin/controle">) {
  const access = await requirePagePermission("CONTROLE");
  const query = await searchParams;
  const code = param(query.code).trim();
  const okMessage = param(query.ok);
  const errorMessage = param(query.error);

  const lookup = code ? await resolveOrderCode(code) : null;

  const booking =
    lookup?.ok
      ? await prisma.booking.findUnique({
          where: { id: lookup.bookingId },
          include: {
            user: { select: { name: true, phone: true, email: true } },
            showtime: { include: { movie: true, cinema: true, auditorium: true } },
            tickets: {
              include: {
                seat: { include: { category: true } },
                ticketType: true,
                scans: {
                  where: { result: "OK" },
                  include: { scannedBy: { select: { name: true } } },
                  orderBy: { createdAt: "desc" },
                  take: 1,
                },
              },
              orderBy: [{ seat: { y: "asc" } }, { seat: { x: "asc" } }],
            },
            productLines: {
              include: { deliveredBy: { select: { name: true } } },
              orderBy: { name: "asc" },
            },
            payments: {
              where: { status: "SUCCESS" },
              orderBy: { createdAt: "desc" },
              take: 1,
            },
          },
        })
      : null;

  const otherCinema =
    booking && !canActOnCinema(access, booking.showtime.cinemaId);

  const paid = booking?.status === "PAID";
  const canAct = paid && !otherCinema;
  const entryState = booking ? entryWindow(booking.showtime.startsAt) : "OPEN";
  const validTickets = booking?.tickets.filter((t) => t.status === "VALID") ?? [];
  const pendingProducts = booking?.productLines.filter((l) => !l.deliveredAt) ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-3xl text-ink-50">Controle et retrait</h1>
        <p className="mt-1 text-sm text-ink-300">
          Saisissez le code de commande du client, ou scannez son QR avec une
          douchette. La fiche montre ses places et les produits a lui remettre.
        </p>
      </div>

      {/* Saisie du code. Formulaire GET : la fiche a une URL, et une douchette
          qui tape le code puis Entree suffit a l'envoyer. */}
      <form
        method="get"
        action="/admin/controle"
        className="flex flex-col gap-3 rounded-xl border border-ink-700 bg-ink-900 p-4 sm:flex-row"
      >
        <input
          name="code"
          defaultValue={code}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          placeholder="CP-7F3K9Q"
          aria-label="Code de commande ou contenu du QR"
          className={`${adminInputClass} h-12 font-mono text-lg uppercase tracking-wider`}
        />
        <Button type="submit" size="md" className="h-12 sm:w-40">
          Rechercher
        </Button>
      </form>

      <p className="text-xs text-ink-400">
        Pas de douchette ? Le{" "}
        <Link href="/scan" className="text-brand-400 hover:underline">
          scanner par camera
        </Link>{" "}
        valide les billets un par un a la porte.
      </p>

      {okMessage && (
        <p
          role="status"
          className="rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-base font-medium text-success"
        >
          {okMessage}
        </p>
      )}
      {(errorMessage || (lookup && !lookup.ok)) && (
        <p
          role="alert"
          className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-base font-medium text-danger"
        >
          {errorMessage || (lookup && !lookup.ok ? lookup.message : "")}
        </p>
      )}

      {booking && (
        <div className="space-y-6">
          {/* En-tete de la commande */}
          <section className="rounded-2xl border border-ink-700 bg-ink-900 p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="font-mono text-2xl font-bold tracking-wider text-brand-400">
                  {booking.reference}
                </p>
                <h2 className="mt-1 font-display text-2xl text-ink-50">
                  {booking.showtime.movie.title}
                </h2>
                <p className="mt-1 text-sm text-ink-300">
                  {stamp(booking.showtime.startsAt)} &middot;{" "}
                  {booking.showtime.cinema.name}, {booking.showtime.auditorium.name}
                </p>
              </div>
              <Badge tone={BOOKING_STATUS[booking.status]?.tone ?? "outline"} className="text-sm">
                {BOOKING_STATUS[booking.status]?.label ?? booking.status}
              </Badge>
            </div>

            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs uppercase tracking-wider text-ink-400">Client</dt>
                <dd className="text-ink-50">
                  {booking.guestName ?? booking.user?.name ?? "Non renseigne"}
                </dd>
                <dd className="text-xs text-ink-400">
                  {booking.guestPhone ?? booking.user?.phone ?? ""}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-ink-400">Paiement</dt>
                <dd className="text-ink-50">{formatFcfa(booking.total)}</dd>
                <dd className="text-xs text-ink-400">
                  {booking.payments[0]
                    ? `${booking.payments[0].provider === "AIRTEL_MONEY" ? "Airtel Money" : booking.payments[0].provider === "MTN_MOMO" ? "MTN MoMo" : booking.payments[0].provider}${booking.paidAt ? `, ${stamp(booking.paidAt)}` : ""}`
                    : "Aucun paiement confirme"}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-ink-400">Contenu</dt>
                <dd className="text-ink-50">
                  {booking.tickets.length} place{booking.tickets.length > 1 ? "s" : ""}
                  {booking.productLines.length > 0 &&
                    `, ${booking.productLines.reduce((n, l) => n + l.quantity, 0)} produit(s)`}
                </dd>
              </div>
            </dl>

            {otherCinema && (
              <p className="mt-4 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning">
                Cette commande concerne {booking.showtime.cinema.name}, pas votre
                cinema. Orientez le client vers le bon site.
              </p>
            )}
            {!paid && (
              <p className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
                Commande non payee : aucune place ni aucun produit ne doit etre remis.
              </p>
            )}
          </section>

          {/* Places */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-xl text-ink-50">Places</h3>
              {canAct && validTickets.length > 0 && (
                <form action={admitTickets}>
                  <input type="hidden" name="bookingId" value={booking.id} />
                  <Button type="submit" disabled={entryState !== "OPEN"}>
                    Valider l&apos;entree ({validTickets.length})
                  </Button>
                </form>
              )}
            </div>

            {paid && entryState !== "OPEN" && validTickets.length > 0 && (
              <p className="text-sm text-warning">
                {entryState === "TOO_EARLY"
                  ? "L'entree ouvre une heure avant la seance."
                  : "La seance a commence il y a plus de 30 minutes : entree fermee."}
              </p>
            )}

            {booking.tickets.length === 0 ? (
              <p className="rounded-xl border border-dashed border-ink-700 p-6 text-center text-sm text-ink-400">
                Aucun billet emis pour cette commande.
              </p>
            ) : (
              <div className="divide-y divide-ink-800 overflow-hidden rounded-xl border border-ink-700 bg-ink-900">
                {booking.tickets.map((ticket) => {
                  const lastScan = ticket.scans[0];
                  return (
                    <div key={ticket.id} className="flex flex-wrap items-center gap-4 p-4">
                      <span className="flex h-12 min-w-14 items-center justify-center rounded-lg bg-brand-500/15 px-2 font-display text-2xl text-brand-300">
                        {ticket.seat.rowLabel}
                        {ticket.seat.number}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-ink-50">
                          {ticket.ticketType.name} &middot; {formatFcfa(ticket.price)}
                        </p>
                        <p className="text-xs text-ink-400">
                          {ticket.seat.category?.name ?? "Standard"}
                          {ticket.ticketType.requiresProof && " · justificatif a verifier"}
                        </p>
                        {ticket.scannedAt && (
                          <p className="text-xs text-ink-400">
                            Entre {stamp(ticket.scannedAt)}
                            {lastScan?.scannedBy?.name && `, par ${lastScan.scannedBy.name}`}
                          </p>
                        )}
                      </div>
                      <Badge tone={TICKET_STATUS[ticket.status]?.tone ?? "outline"}>
                        {TICKET_STATUS[ticket.status]?.label ?? ticket.status}
                      </Badge>
                      {canAct && ticket.status === "VALID" && validTickets.length > 1 && (
                        <form action={admitTickets}>
                          <input type="hidden" name="bookingId" value={booking.id} />
                          <input type="hidden" name="ticketId" value={ticket.id} />
                          <Button
                            type="submit"
                            variant="secondary"
                            size="sm"
                            disabled={entryState !== "OPEN"}
                          >
                            Faire entrer
                          </Button>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Produits */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-xl text-ink-50">Produits a remettre</h3>
              {canAct && pendingProducts.length > 0 && (
                <form action={deliverProducts}>
                  <input type="hidden" name="bookingId" value={booking.id} />
                  <Button type="submit">Tout remettre ({pendingProducts.length})</Button>
                </form>
              )}
            </div>

            {booking.productLines.length === 0 ? (
              <p className="rounded-xl border border-dashed border-ink-700 p-6 text-center text-sm text-ink-400">
                Aucun produit dans cette commande.
              </p>
            ) : (
              <div className="divide-y divide-ink-800 overflow-hidden rounded-xl border border-ink-700 bg-ink-900">
                {booking.productLines.map((line) => (
                  <div key={line.id} className="flex flex-wrap items-center gap-4 p-4">
                    <span className="flex h-12 min-w-14 items-center justify-center rounded-lg bg-ink-800 px-2 font-display text-2xl text-ink-50">
                      {line.quantity}&times;
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-ink-50">{line.name}</p>
                      <p className="text-xs text-ink-400">
                        {formatFcfa(line.unitPrice)} l&apos;unite &middot;{" "}
                        {formatFcfa(line.unitPrice * line.quantity)}
                      </p>
                      {line.deliveredAt && (
                        <p className="text-xs text-ink-400">
                          Remis {stamp(line.deliveredAt)}
                          {line.deliveredBy?.name && `, par ${line.deliveredBy.name}`}
                        </p>
                      )}
                    </div>
                    {line.deliveredAt ? (
                      <Badge tone="success">Remis</Badge>
                    ) : (
                      <Badge tone="outline">A remettre</Badge>
                    )}
                    {canAct && !line.deliveredAt && pendingProducts.length > 1 && (
                      <form action={deliverProducts}>
                        <input type="hidden" name="bookingId" value={booking.id} />
                        <input type="hidden" name="lineId" value={line.id} />
                        <Button type="submit" variant="secondary" size="sm">
                          Remettre
                        </Button>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
