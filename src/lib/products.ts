/**
 * Produits vendus avec les billets : snacks, boissons, accessoires.
 */

import { prisma } from "./prisma";
import type { ProductCategory } from "@/generated/prisma/enums";

export const PRODUCT_CATEGORY_LABELS: Record<ProductCategory, string> = {
  SNACK: "Snack",
  DRINK: "Boisson",
  MENU: "Menu",
  ACCESSORY: "Accessoire",
  OTHER: "Autre",
};

export const PRODUCT_CATEGORIES = Object.keys(
  PRODUCT_CATEGORY_LABELS,
) as ProductCategory[];

/** Quantite maximale d'un meme produit dans une commande. */
export const MAX_PRODUCT_QUANTITY = 20;

/**
 * Produits proposes a la vente pour une seance de ce cinema : actifs, communs
 * a tous les sites ou propres a celui-ci, et pas en rupture.
 */
export function findSellableProducts(cinemaId: string) {
  return prisma.product.findMany({
    where: {
      active: true,
      OR: [{ cinemaId: null }, { cinemaId }],
      AND: [{ OR: [{ stock: null }, { stock: { gt: 0 } }] }],
    },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
}
