/**
 * Liste des acces du back-office, sans dependance serveur : importable aussi
 * bien par les pages que par les formulaires du navigateur.
 */

import type { Permission } from "@/generated/prisma/enums";

export interface PermissionInfo {
  key: Permission;
  label: string;
  description: string;
  /** Page du back-office ouverte par cet acces. */
  href: string;
}

export const PERMISSIONS: PermissionInfo[] = [
  {
    key: "CONTROLE",
    label: "Controle et retrait",
    description: "Saisir les codes, valider les entrees, remettre les produits.",
    href: "/admin/controle",
  },
  {
    key: "COMMANDES",
    label: "Commandes et paiements",
    description: "Consulter les commandes, les paiements et les recettes.",
    href: "/admin/commandes",
  },
  {
    key: "SEANCES",
    label: "Seances",
    description: "Programmer, modifier et annuler les seances.",
    href: "/admin/seances",
  },
  {
    key: "FILMS",
    label: "Films",
    description: "Ajouter, modifier, mettre a l'affiche ou retirer un film.",
    href: "/admin/films",
  },
  {
    key: "PRODUITS",
    label: "Produits",
    description: "Snacks, boissons et accessoires : prix, stock, catalogue.",
    href: "/admin/produits",
  },
  {
    key: "TARIFS",
    label: "Tarifs",
    description: "Regles de prix des billets.",
    href: "/admin/tarifs",
  },
  {
    key: "SALLES",
    label: "Salles et plans",
    description: "Salles, plans de sieges et sites.",
    href: "/admin/salles",
  },
];

export const ALL_PERMISSIONS: Permission[] = PERMISSIONS.map((p) => p.key);

/** Acces coches d'office selon le role choisi, modifiables ensuite. */
export const DEFAULT_PERMISSIONS: Record<string, Permission[]> = {
  STAFF: ["CONTROLE"],
  MANAGER: ALL_PERMISSIONS,
  ADMIN: [],
  CUSTOMER: [],
};

/** Garde seulement les valeurs connues d'une liste venue d'un formulaire. */
export function parsePermissions(values: FormDataEntryValue[]): Permission[] {
  const known = new Set<string>(ALL_PERMISSIONS);
  return [...new Set(values.map(String).filter((v) => known.has(v)))] as Permission[];
}
