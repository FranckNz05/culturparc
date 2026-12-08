/**
 * Retrouve une commande a partir de ce que le client presente au comptoir.
 *
 * Trois formes sont acceptees, parce que les clients arrivent avec l'une ou
 * l'autre :
 * - la reference de commande, tapee ("CP-7F3K9Q", "cp 7f3k9q", "7F3K9Q") ;
 * - le QR de commande, qui encode cette meme reference ;
 * - le QR d'un des billets (CP1.xxx), qui ramene a sa commande.
 */

import { prisma } from "./prisma";
import { decodeTicketPayload, hashTicketCode, InvalidTicketCodeError } from "./qr";
import { EARLY_ENTRY_MINUTES, LATE_ENTRY_MINUTES } from "./scan";

export type LookupResult =
  | { ok: true; bookingId: string }
  | { ok: false; message: string };

/** "cp 7f3k9q" ou "7F3K9Q" -> "CP-7F3K9Q" */
export function normalizeReference(input: string): string | null {
  const cleaned = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = cleaned.startsWith("CP") && cleaned.length === 8 ? cleaned.slice(2) : cleaned;
  return /^[A-Z0-9]{6}$/.test(body) ? `CP-${body}` : null;
}

export async function resolveOrderCode(raw: string): Promise<LookupResult> {
  const code = raw.trim();

  if (!code) return { ok: false, message: "Saisissez ou scannez un code." };

  // QR d'un billet individuel.
  if (code.startsWith("CP1.")) {
    try {
      const payload = decodeTicketPayload(code);
      const ticket = await prisma.ticket.findUnique({
        where: { id: payload.ticketId },
        select: { bookingId: true, qrHash: true },
      });

      if (!ticket || ticket.qrHash !== hashTicketCode(code)) {
        return { ok: false, message: "Aucun billet actif ne correspond a ce QR." };
      }

      return { ok: true, bookingId: ticket.bookingId };
    } catch (error) {
      return {
        ok: false,
        message:
          error instanceof InvalidTicketCodeError
            ? error.message
            : "Ce QR n'a pas ete emis par Culture Parc.",
      };
    }
  }

  const reference = normalizeReference(code);

  if (!reference) {
    return {
      ok: false,
      message: "Code non reconnu. Format attendu : CP-7F3K9Q, ou scannez le QR.",
    };
  }

  const booking = await prisma.booking.findUnique({
    where: { reference },
    select: { id: true },
  });

  return booking
    ? { ok: true, bookingId: booking.id }
    : { ok: false, message: `Aucune commande ${reference}.` };
}

export type EntryWindow = "OPEN" | "TOO_EARLY" | "TOO_LATE";

/** Meme fenetre d'entree que le scan a la porte. */
export function entryWindow(startsAt: Date, now = Date.now()): EntryWindow {
  const start = startsAt.getTime();
  if (now < start - EARLY_ENTRY_MINUTES * 60_000) return "TOO_EARLY";
  if (now > start + LATE_ENTRY_MINUTES * 60_000) return "TOO_LATE";
  return "OPEN";
}
