import { prisma } from "@/lib/prisma";
import { requirePagePermission, scopedCinemaId } from "@/lib/permissions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatFcfa } from "@/lib/utils";
import { PRODUCT_CATEGORIES, PRODUCT_CATEGORY_LABELS } from "@/lib/products";
import { toggleProduct } from "./actions";
import { DeleteProductForm, EditProductForm, NewProductForm } from "./product-forms";

export const dynamic = "force-dynamic";

export default async function ProductsAdminPage() {
  const access = await requirePagePermission("PRODUITS");
  const lockedCinemaId =
    scopedCinemaId(access);

  const [products, cinemas, sales] = await Promise.all([
    prisma.product.findMany({
      where: lockedCinemaId ? { cinemaId: lockedCinemaId } : {},
      include: { cinema: { select: { name: true } } },
      orderBy: [{ active: "desc" }, { sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.cinema.findMany({
      select: { id: true, name: true, city: true },
      orderBy: { sortOrder: "asc" },
    }),
    // Quantites vendues sur des commandes payees, pour reperer ce qui tourne.
    prisma.bookingProductLine.groupBy({
      by: ["productId"],
      where: { booking: { status: "PAID" } },
      _sum: { quantity: true },
    }),
  ]);

  const soldById = new Map(sales.map((s) => [s.productId, s._sum.quantity ?? 0]));

  const cinemaOptions = cinemas.map((c) => ({
    value: c.id,
    label: `${c.name} (${c.city})`,
  }));
  const categoryOptions = PRODUCT_CATEGORIES.map((c) => ({
    value: c,
    label: PRODUCT_CATEGORY_LABELS[c],
  }));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl text-ink-50">Produits</h1>
        <p className="mt-1 text-sm text-ink-300">
          Snacks, boissons et accessoires vendus avec les billets.{" "}
          {products.length} produit{products.length > 1 ? "s" : ""} au catalogue.
        </p>
      </div>

      <NewProductForm
        cinemas={cinemaOptions}
        categories={categoryOptions}
        lockedCinemaId={lockedCinemaId}
      />

      {products.length === 0 ? (
        <p className="rounded-xl border border-dashed border-ink-700 p-8 text-center text-sm text-ink-400">
          Aucun produit pour le moment.
        </p>
      ) : (
        <div className="space-y-3">
          {products.map((product) => {
            const outOfStock = product.stock !== null && product.stock <= 0;

            return (
              <div
                key={product.id}
                className={`rounded-xl border border-ink-700 bg-ink-900 ${
                  product.active ? "" : "opacity-60"
                }`}
              >
                <div className="flex flex-wrap items-center gap-4 p-4">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-ink-800 text-xs text-ink-400">
                    {product.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.imageUrl}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      PRODUCT_CATEGORY_LABELS[product.category]
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-ink-50">{product.name}</p>
                      <Badge tone="outline">
                        {PRODUCT_CATEGORY_LABELS[product.category]}
                      </Badge>
                      {!product.active && <Badge tone="outline">Desactive</Badge>}
                      {outOfStock && <Badge tone="danger">Rupture</Badge>}
                    </div>
                    <p className="text-xs text-ink-400">
                      {product.cinema?.name ?? "Tous les sites"} &middot;{" "}
                      {product.stock === null
                        ? "stock non suivi"
                        : `${product.stock} en stock`}{" "}
                      &middot; {soldById.get(product.id) ?? 0} vendu
                      {(soldById.get(product.id) ?? 0) > 1 ? "s" : ""}
                    </p>
                    {product.description && (
                      <p className="text-xs text-ink-300">{product.description}</p>
                    )}
                  </div>

                  <p className="font-display text-xl text-brand-400">
                    {formatFcfa(product.price)}
                  </p>

                  <form action={toggleProduct}>
                    <input type="hidden" name="productId" value={product.id} />
                    <Button type="submit" variant="secondary" size="sm">
                      {product.active ? "Desactiver" : "Activer"}
                    </Button>
                  </form>
                </div>

                <details className="group border-t border-ink-800">
                  <summary className="cursor-pointer select-none px-4 py-2 text-sm text-ink-300 hover:text-brand-400">
                    Modifier ou supprimer
                  </summary>
                  <div className="space-y-6 px-4 pb-4 pt-2">
                    <EditProductForm
                      product={{
                        id: product.id,
                        name: product.name,
                        description: product.description,
                        category: product.category,
                        price: product.price,
                        cinemaId: product.cinemaId,
                        stock: product.stock,
                        sortOrder: product.sortOrder,
                        imageUrl: product.imageUrl,
                      }}
                      cinemas={cinemaOptions}
                      categories={categoryOptions}
                      lockedCinemaId={lockedCinemaId}
                    />
                    <div className="border-t border-ink-800 pt-4">
                      <p className="mb-2 text-xs text-ink-400">
                        Les commandes passees conservent le nom et le prix payes :
                        la suppression ne les affecte pas.
                      </p>
                      <DeleteProductForm productId={product.id} name={product.name} />
                    </div>
                  </div>
                </details>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
