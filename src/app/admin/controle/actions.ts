"use server";

import { redirect } from "next/navigation";
import { canActOnCinema, requirePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { entryWindow } from "@/lib/order-lookup";

const DEVICE = "Back office - comptoir";

/** Retour a la fiche de la commande, avec un message pour le guichetier. */
function backTo(reference: string, message: string, tone: "ok" | "error"): never {
  const params = new URLSearchParams({ code: reference, [tone]: message });
  redirect(`/admin/controle?${params.toString()}`);
}

/**
 * Charge la commande et verifie que l'agent peut agir dessus : commande payee,
 * et seance de son cinema quand il est rattache a un site.
 */
async function loadForAction(bookingId: string) {
  const session = await requirePermission("CONTROLE");
  if (!session) redirect("/admin?refuse=1");

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { showtime: { select: { cinemaId: true, startsAt: true } } },
  });

  if (!booking) redirect("/admin/controle?error=Commande+introuvable.");

  if (
    !canActOnCinema(session, booking.showtime.cinemaId)
  ) {
    backTo(booking.reference, "Cette commande concerne un autre cinema.", "error");
  }

  if (booking.status !== "PAID") {
    backTo(booking.reference, "Commande non payee : rien ne peut etre remis.", "error");
  }

  return { session, booking };
}

/**
 * Valide l'entree en salle : un billet precis, ou tous les billets encore
 * valides de la commande. Meme fenetre horaire que le scan a la porte.
 */
export async function admitTickets(formData: FormData): Promise<void> {
  const bookingId = String(formData.get("bookingId") ?? "");
  const ticketId = String(formData.get("ticketId") ?? "") || null;

  const { session, booking } = await loadForAction(bookingId);

  const entryState = entryWindow(booking.showtime.startsAt);
  if (entryState === "TOO_EARLY") {
    backTo(booking.reference, "Trop tot : l'entree ouvre une heure avant la seance.", "error");
  }
  if (entryState === "TOO_LATE") {
    backTo(
      booking.reference,
      "La seance a commence il y a plus de 30 minutes : entree refusee.",
      "error",
    );
  }

  const tickets = await prisma.ticket.findMany({
    where: {
      bookingId,
      status: "VALID",
      ...(ticketId ? { id: ticketId } : {}),
    },
    select: { id: true },
  });

  let admitted = 0;

  for (const ticket of tickets) {
    // Conditionnel : si la porte scanne le meme billet au meme instant, un
    // seul des deux passages compte.
    const claimed = await prisma.ticket.updateMany({
      where: { id: ticket.id, status: "VALID" },
      data: { status: "SCANNED", scannedAt: new Date() },
    });

    if (claimed.count === 1) {
      admitted++;
      await prisma.scanLog.create({
        data: {
          ticketId: ticket.id,
          result: "OK",
          rawPayload: booking.reference,
          scannedById: session.userId,
          device: DEVICE,
        },
      });
    }
  }

  if (admitted === 0) {
    backTo(booking.reference, "Aucun billet a valider : deja utilise.", "error");
  }

  backTo(
    booking.reference,
    `Entree validee pour ${admitted} place${admitted > 1 ? "s" : ""}.`,
    "ok",
  );
}

/** Remet un produit, ou tous les produits pas encore remis de la commande. */
export async function deliverProducts(formData: FormData): Promise<void> {
  const bookingId = String(formData.get("bookingId") ?? "");
  const lineId = String(formData.get("lineId") ?? "") || null;

  const { session, booking } = await loadForAction(bookingId);

  const result = await prisma.bookingProductLine.updateMany({
    where: {
      bookingId,
      deliveredAt: null,
      ...(lineId ? { id: lineId } : {}),
    },
    data: { deliveredAt: new Date(), deliveredById: session.userId },
  });

  if (result.count === 0) {
    backTo(booking.reference, "Ces produits ont deja ete remis.", "error");
  }

  backTo(
    booking.reference,
    result.count > 1
      ? `${result.count} produits marques comme remis.`
      : "Produit marque comme remis.",
    "ok",
  );
}
