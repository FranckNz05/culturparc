"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export interface RuleState {
  error?: string;
  success?: string;
}

/** "14:00" -> 840 */
function timeToMinute(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

const ruleSchema = z.object({
  ruleId: z.string().min(1),
  label: z.string().trim().min(1, "Indiquez un libelle."),
  ticketTypeId: z.string().min(1, "Choisissez un type de billet."),
  amount: z.coerce.number().int().min(0, "Le prix ne peut pas etre negatif."),
  priority: z.coerce.number().int().default(0),
});

export async function updateRule(
  _prev: RuleState,
  formData: FormData,
): Promise<RuleState> {
  const access = await requirePermission("TARIFS");
  if (!access) return { error: "Acces refuse." };

  const parsed = ruleSchema.safeParse({
    ruleId: formData.get("ruleId"),
    label: formData.get("label"),
    ticketTypeId: formData.get("ticketTypeId"),
    amount: formData.get("amount"),
    priority: formData.get("priority") || 0,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Formulaire invalide." };
  }

  const input = parsed.data;

  const exists = await prisma.priceRule.findUnique({ where: { id: input.ruleId } });
  if (!exists) return { error: "Regle introuvable." };

  const days = formData
    .getAll("daysOfWeek")
    .map((d) => Number(d))
    .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);

  // Le prix d'une reservation est fige au moment du paiement : modifier une
  // regle ne change rien aux billets deja vendus.
  await prisma.priceRule.update({
    where: { id: input.ruleId },
    data: {
      label: input.label,
      ticketTypeId: input.ticketTypeId,
      amount: input.amount,
      priority: input.priority,
      cinemaId: String(formData.get("cinemaId") ?? "") || null,
      movieId: String(formData.get("movieId") ?? "") || null,
      seatCategoryId: String(formData.get("seatCategoryId") ?? "") || null,
      daysOfWeek: days,
      startMinute: timeToMinute(String(formData.get("startTime") ?? "")),
      endMinute: timeToMinute(String(formData.get("endTime") ?? "")),
    },
  });

  revalidatePath("/admin/tarifs");
  redirect("/admin/tarifs");
}

/** Une regle n'est referencee par aucune vente : la supprimer est sans risque. */
export async function deleteRule(formData: FormData): Promise<void> {
  const access = await requirePermission("TARIFS");
  if (!access) return;

  const id = String(formData.get("ruleId") ?? "");
  if (!id) return;

  await prisma.priceRule.deleteMany({ where: { id } });

  revalidatePath("/admin/tarifs");
  redirect("/admin/tarifs");
}
