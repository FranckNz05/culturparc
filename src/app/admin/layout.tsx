import Link from "next/link";
import { can, getStaffAccess, redirectOutsider } from "@/lib/permissions";
import type { Permission } from "@/generated/prisma/enums";
import { Logo } from "@/components/logo";

export const dynamic = "force-dynamic";

// Chaque entree suit un acces du compte ; "Comptes" et "Sites" (ouverture
// d'une ville) restent aux administrateurs. Les pages verifient elles-memes
// leur acces : masquer un lien ne protege rien.
const NAV: { href: string; label: string; permission: Permission | "ADMIN" }[] = [
  { href: "/admin", label: "Tableau de bord", permission: "COMMANDES" },
  { href: "/admin/controle", label: "Controle et retrait", permission: "CONTROLE" },
  { href: "/admin/commandes", label: "Commandes et paiements", permission: "COMMANDES" },
  { href: "/admin/seances", label: "Seances", permission: "SEANCES" },
  { href: "/admin/films", label: "Films", permission: "FILMS" },
  { href: "/admin/produits", label: "Produits", permission: "PRODUITS" },
  { href: "/admin/salles", label: "Salles et plans", permission: "SALLES" },
  { href: "/admin/sites", label: "Sites et villes", permission: "SALLES" },
  { href: "/admin/tarifs", label: "Tarifs", permission: "TARIFS" },
  { href: "/admin/utilisateurs", label: "Comptes et acces", permission: "ADMIN" },
];

export default async function AdminLayout({
  children,
}: LayoutProps<"/admin">) {
  const access = await getStaffAccess();

  if (!access) {
    return redirectOutsider("/admin");
  }

  const nav = NAV.filter((item) =>
    item.permission === "ADMIN" ? access.isAdmin : can(access, item.permission),
  );

  return (
    <div className="flex min-h-screen flex-col bg-ink-950">
      <header className="border-b border-ink-800 bg-ink-900">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-3">
          <Link href="/admin" className="shrink-0">
            <Logo />
          </Link>

          <span className="hidden rounded-full bg-brand-500/15 px-3 py-1 text-xs font-medium text-brand-300 sm:inline">
            Administration
          </span>

          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden text-ink-300 sm:inline">
              {access.name}
            </span>
            <Link href="/" className="text-ink-300 hover:text-brand-400">
              Voir le site
            </Link>
          </div>
        </div>

        <nav className="border-t border-ink-800">
          <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-2 scrollbar-slim">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="whitespace-nowrap rounded-lg px-3 py-1.5 text-sm text-ink-200 transition-colors hover:bg-ink-800 hover:text-ink-50"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8">{children}</main>
    </div>
  );
}
