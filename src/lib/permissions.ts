/**
 * Acces au back-office, accordes compte par compte.
 *
 * Le role dit qui est la personne (client, personnel, administrateur) ; les
 * permissions disent ce qu'elle peut faire. Un administrateur peut tout. Un
 * membre du personnel n'a que les acces coches sur son compte : celui qui
 * valide les codes au comptoir ne touche ni au programme ni aux tarifs.
 *
 * Les droits sont relus en base a chaque verification, et non depuis le
 * jeton de session : un acces retire s'applique immediatement, sans attendre
 * que la personne se reconnecte.
 */

import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "./prisma";
import type { Permission, Role } from "@/generated/prisma/enums";
import { ALL_PERMISSIONS, PERMISSIONS } from "./permission-list";

export { ALL_PERMISSIONS, PERMISSIONS, type PermissionInfo } from "./permission-list";

export interface StaffAccess {
  userId: string;
  name: string;
  role: Role;
  isAdmin: boolean;
  /** Cinema de rattachement ; null pour un administrateur, qui voit tout. */
  cinemaId: string | null;
  permissions: Set<Permission>;
}

/**
 * Acces du compte connecte, ou null s'il ne fait pas partie du personnel.
 * Mis en cache pour la duree d'une requete : layout et page partagent la
 * meme lecture.
 */
export const getStaffAccess = cache(async (): Promise<StaffAccess | null> => {
  const session = await auth();
  if (!session?.user?.id) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, role: true, cinemaId: true, permissions: true },
  });

  if (!user || user.role === "CUSTOMER") return null;

  const isAdmin = user.role === "ADMIN";

  return {
    userId: user.id,
    name: user.name,
    role: user.role,
    isAdmin,
    cinemaId: isAdmin ? null : user.cinemaId,
    permissions: new Set(isAdmin ? ALL_PERMISSIONS : user.permissions),
  };
});

export function can(access: StaffAccess | null, permission: Permission): boolean {
  return Boolean(access && (access.isAdmin || access.permissions.has(permission)));
}

/** Pour les actions serveur et les routes : null si l'acces est refuse. */
export async function requirePermission(
  permission: Permission,
): Promise<StaffAccess | null> {
  const access = await getStaffAccess();
  return can(access, permission) ? access : null;
}

/**
 * Pour les pages du back-office : renvoie vers l'accueil de l'administration
 * (qui oriente vers une page autorisee) quand l'acces manque.
 */
export async function requirePagePermission(permission: Permission): Promise<StaffAccess> {
  const access = await getStaffAccess();
  if (!access) return redirectOutsider("/admin");
  if (!can(access, permission)) redirect("/admin?refuse=1");
  return access;
}

/**
 * Sortie pour qui n'est pas du personnel. Un visiteur va se connecter ; un
 * client deja connecte va sur son compte. Le renvoyer vers la connexion
 * bouclerait : la page de connexion redirige aussitot un compte connecte vers
 * la page d'origine.
 */
export async function redirectOutsider(callbackUrl: string): Promise<never> {
  const session = await auth();
  redirect(
    session?.user
      ? "/mon-compte"
      : `/connexion?callbackUrl=${encodeURIComponent(callbackUrl)}`,
  );
}

/**
 * Premiere page du back-office que ce compte peut ouvrir, ou null s'il n'en a
 * aucune.
 */
export function firstAllowedPage(access: StaffAccess): string | null {
  return PERMISSIONS.find((p) => can(access, p.key))?.href ?? null;
}

/**
 * Cinema auquel limiter les donnees et les modifications : celui du compte,
 * sauf pour un administrateur.
 */
export function scopedCinemaId(access: StaffAccess): string | null {
  return access.isAdmin ? null : access.cinemaId;
}

/** Vrai si ce compte peut agir sur les donnees de ce cinema. */
export function canActOnCinema(access: StaffAccess, cinemaId: string | null): boolean {
  const scope = scopedCinemaId(access);
  return !scope || scope === cinemaId;
}

/** Reserve aux administrateurs (comptes, ouverture et fermeture de sites). */
export async function requireAdmin(): Promise<StaffAccess | null> {
  const access = await getStaffAccess();
  return access?.isAdmin ? access : null;
}
