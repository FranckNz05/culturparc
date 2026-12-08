"use client";

import { useActionState } from "react";
import {
  adminInputClass as inputClass,
  FormFeedback,
  SubmitButton,
} from "@/components/admin/form-feedback";
import { MediaField } from "@/components/media-field";
import {
  createProduct,
  deleteProduct,
  updateProduct,
  type ProductState,
} from "./actions";

export interface ProductFormValues {
  id: string;
  name: string;
  description: string | null;
  category: string;
  price: number;
  cinemaId: string | null;
  stock: number | null;
  sortOrder: number;
  imageUrl: string | null;
}

interface Option {
  value: string;
  label: string;
}

function ProductFields({
  product,
  cinemas,
  categories,
  lockedCinemaId,
}: {
  product?: ProductFormValues;
  cinemas: Option[];
  categories: Option[];
  /** Manager rattache a un cinema : le choix du site lui est impose. */
  lockedCinemaId: string | null;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <label className="space-y-1.5">
        <span className="text-sm text-ink-100">Nom</span>
        <input
          name="name"
          required
          defaultValue={product?.name}
          placeholder="Pop-corn moyen"
          className={inputClass}
        />
      </label>

      <label className="space-y-1.5">
        <span className="text-sm text-ink-100">Categorie</span>
        <select
          name="category"
          defaultValue={product?.category ?? "SNACK"}
          className={inputClass}
        >
          {categories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>

      <label className="space-y-1.5">
        <span className="text-sm text-ink-100">Prix (FCFA)</span>
        <input
          type="number"
          name="price"
          min={0}
          step={50}
          required
          defaultValue={product?.price}
          className={inputClass}
        />
      </label>

      <label className="space-y-1.5">
        <span className="text-sm text-ink-100">Vendu a</span>
        <select
          name="cinemaId"
          defaultValue={lockedCinemaId ?? product?.cinemaId ?? ""}
          disabled={Boolean(lockedCinemaId)}
          className={inputClass}
        >
          <option value="">Tous les sites</option>
          {cinemas.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        {lockedCinemaId && (
          <input type="hidden" name="cinemaId" value={lockedCinemaId} />
        )}
      </label>

      <label className="space-y-1.5">
        <span className="text-sm text-ink-100">Stock (facultatif)</span>
        <input
          type="number"
          name="stock"
          min={0}
          defaultValue={product?.stock ?? ""}
          placeholder="Non suivi"
          className={inputClass}
        />
      </label>

      <label className="space-y-1.5">
        <span className="text-sm text-ink-100">Ordre d&apos;affichage</span>
        <input
          type="number"
          name="sortOrder"
          defaultValue={product?.sortOrder ?? 0}
          className={inputClass}
        />
      </label>

      <label className="space-y-1.5 sm:col-span-2">
        <span className="text-sm text-ink-100">Description (facultatif)</span>
        <input
          name="description"
          defaultValue={product?.description ?? ""}
          placeholder="Sucre ou sale"
          className={inputClass}
        />
      </label>

      <div className="space-y-2">
        <MediaField
          label="Photo"
          name="image"
          accept="image/jpeg,image/png,image/webp,image/avif"
          urlPlaceholder="https://.../photo.jpg"
          currentUrl={product?.imageUrl}
          hint="JPEG, PNG ou WebP, 5 Mo maximum"
        />
        {product?.imageUrl && (
          <label className="flex items-center gap-2 text-xs text-ink-300">
            <input
              type="checkbox"
              name="removeImage"
              className="h-4 w-4 accent-brand-500"
            />
            Retirer la photo actuelle
          </label>
        )}
      </div>
    </div>
  );
}

export function NewProductForm(props: {
  cinemas: Option[];
  categories: Option[];
  lockedCinemaId: string | null;
}) {
  const [state, formAction] = useActionState<ProductState, FormData>(
    createProduct,
    {},
  );

  return (
    <form
      action={formAction}
      className="space-y-4 rounded-xl border border-ink-700 bg-ink-900 p-5"
    >
      <div>
        <h2 className="font-display text-xl text-ink-50">Ajouter un produit</h2>
        <p className="mt-1 text-xs text-ink-400">
          Les produits actifs sont proposes au client juste apres le choix des
          places, et ajoutes au montant a payer.
        </p>
      </div>

      <ProductFields {...props} />
      <FormFeedback state={state} />
      <SubmitButton label="Ajouter le produit" pendingLabel="Ajout..." />
    </form>
  );
}

export function EditProductForm(props: {
  product: ProductFormValues;
  cinemas: Option[];
  categories: Option[];
  lockedCinemaId: string | null;
}) {
  const [state, formAction] = useActionState<ProductState, FormData>(
    updateProduct,
    {},
  );

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="productId" value={props.product.id} />
      <ProductFields {...props} />
      <FormFeedback state={state} />
      <SubmitButton label="Enregistrer" pendingLabel="Enregistrement..." />
    </form>
  );
}

export function DeleteProductForm({
  productId,
  name,
}: {
  productId: string;
  name: string;
}) {
  const [state, formAction] = useActionState<ProductState, FormData>(
    deleteProduct,
    {},
  );

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm(`Supprimer definitivement "${name}" du catalogue ?`)) {
          e.preventDefault();
        }
      }}
      className="space-y-2"
    >
      <input type="hidden" name="productId" value={productId} />
      <SubmitButton
        label="Supprimer"
        pendingLabel="Suppression..."
        variant="danger"
        size="sm"
      />
      <FormFeedback state={state} />
    </form>
  );
}
