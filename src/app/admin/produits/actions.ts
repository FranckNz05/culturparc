"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  canActOnCinema,
  requirePermission,
  type StaffAccess,
} from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { MediaUploadError, resolveMediaInput } from "@/lib/media";
import { PRODUCT_CATEGORIES } from "@/lib/products";

export interface ProductState {
  error?: string;
  success?: string;
}

const optionalInt = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : Number(v)))
  .refine((v) => v === null || (Number.isInteger(v) && v >= 0), {
    message: "Le stock doit etre un nombre entier positif, ou vide.",
  });

const productSchema = z.object({
  name: z.string().trim().min(2, "Indiquez le nom du produit."),
  description: z.string().trim().optional(),
  category: z.enum(PRODUCT_CATEGORIES as [string, ...string[]]),
  price: z.coerce
    .number()
    .int("Le prix est un nombre entier de FCFA.")
    .min(0, "Le prix ne peut pas etre negatif."),
  cinemaId: z.string().optional(),
  stock: optionalInt,
  sortOrder: z.coerce.number().int().default(0),
});

function readProductForm(formData: FormData) {
  return productSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    category: formData.get("category"),
    price: formData.get("price"),
    cinemaId: formData.get("cinemaId") ?? "",
    stock: String(formData.get("stock") ?? ""),
    sortOrder: formData.get("sortOrder") || 0,
  });
}

/**
 * Un manager rattache a un cinema ne gere que les produits de ce cinema : il
 * ne doit pas pouvoir changer le prix du pop-corn dans les autres villes.
 */
function scopeError(access: StaffAccess, cinemaId: string | null): string | null {
  return canActOnCinema(access, cinemaId)
    ? null
    : "Vous ne pouvez gerer que les produits de votre cinema.";
}

function revalidateProducts() {
  revalidatePath("/admin/produits");
  revalidatePath("/commande/[reference]", "page");
}

export async function createProduct(
  _prev: ProductState,
  formData: FormData,
): Promise<ProductState> {
  const access = await requirePermission("PRODUITS");
  if (!access) return { error: "Acces refuse." };

  const parsed = readProductForm(formData);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Formulaire invalide." };
  }

  const input = parsed.data;
  const cinemaId = input.cinemaId || null;

  const denied = scopeError(access, cinemaId);
  if (denied) return { error: denied };

  let imageUrl: string | null;
  try {
    imageUrl = await resolveMediaInput({
      file: formData.get("imageFile") as File | null,
      url: String(formData.get("imageUrl") ?? ""),
      kind: "IMAGE",
    });
  } catch (error) {
    if (error instanceof MediaUploadError) return { error: error.message };
    throw error;
  }

  const product = await prisma.product.create({
    data: {
      name: input.name,
      description: input.description || null,
      category: input.category as "SNACK",
      price: input.price,
      cinemaId,
      stock: input.stock,
      sortOrder: input.sortOrder,
      imageUrl,
    },
  });

  revalidateProducts();
  return { success: `${product.name} ajoute au catalogue.` };
}

export async function updateProduct(
  _prev: ProductState,
  formData: FormData,
): Promise<ProductState> {
  const access = await requirePermission("PRODUITS");
  if (!access) return { error: "Acces refuse." };

  const id = String(formData.get("productId") ?? "");
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) return { error: "Produit introuvable." };

  const parsed = readProductForm(formData);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Formulaire invalide." };
  }

  const input = parsed.data;
  const cinemaId = input.cinemaId || null;

  const denied =
    scopeError(access, existing.cinemaId) ?? scopeError(access, cinemaId);
  if (denied) return { error: denied };

  let imageUrl: string | null;
  try {
    imageUrl = await resolveMediaInput({
      file: formData.get("imageFile") as File | null,
      url: String(formData.get("imageUrl") ?? ""),
      kind: "IMAGE",
      current: formData.get("removeImage") ? null : existing.imageUrl,
    });
  } catch (error) {
    if (error instanceof MediaUploadError) return { error: error.message };
    throw error;
  }

  // Les commandes deja passees gardent leur nom et leur prix : ils ont ete
  // recopies dans chaque ligne au moment du paiement.
  await prisma.product.update({
    where: { id },
    data: {
      name: input.name,
      description: input.description || null,
      category: input.category as "SNACK",
      price: input.price,
      cinemaId,
      stock: input.stock,
      sortOrder: input.sortOrder,
      imageUrl,
    },
  });

  revalidateProducts();
  return { success: `${input.name} mis a jour.` };
}

export async function toggleProduct(formData: FormData): Promise<void> {
  const access = await requirePermission("PRODUITS");
  if (!access) return;

  const id = String(formData.get("productId") ?? "");
  const product = await prisma.product.findUnique({ where: { id } });
  if (!product || scopeError(access, product.cinemaId)) return;

  await prisma.product.update({
    where: { id },
    data: { active: !product.active },
  });

  revalidateProducts();
}

/**
 * Supprime un produit du catalogue.
 *
 * Sans danger pour l'historique : chaque commande a recopie le nom et le prix
 * du produit, et la remise au comptoir reste possible apres la suppression.
 */
export async function deleteProduct(
  _prev: ProductState,
  formData: FormData,
): Promise<ProductState> {
  const access = await requirePermission("PRODUITS");
  if (!access) return { error: "Acces refuse." };

  const id = String(formData.get("productId") ?? "");
  const product = await prisma.product.findUnique({ where: { id } });
  if (!product) return { error: "Produit introuvable." };

  const denied = scopeError(access, product.cinemaId);
  if (denied) return { error: denied };

  await prisma.product.delete({ where: { id } });

  revalidateProducts();
  return { success: `${product.name} supprime.` };
}
