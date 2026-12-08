"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  adminInputClass as inputClass,
  FormFeedback,
  SubmitButton,
} from "@/components/admin/form-feedback";
import { deleteRule, updateRule, type RuleState } from "./actions";

const DAY_NAMES = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];

interface Option {
  value: string;
  label: string;
}

export interface EditableRule {
  id: string;
  label: string;
  ticketTypeId: string;
  amount: number;
  priority: number;
  cinemaId: string | null;
  movieId: string | null;
  seatCategoryId: string | null;
  daysOfWeek: number[];
  /** "HH:MM" ou chaine vide. */
  startTime: string;
  endTime: string;
}

export function EditRuleForm({
  rule,
  ticketTypes,
  cinemas,
  movies,
  categories,
}: {
  rule: EditableRule;
  ticketTypes: Option[];
  cinemas: Option[];
  movies: Option[];
  categories: Option[];
}) {
  const [state, formAction] = useActionState<RuleState, FormData>(updateRule, {});

  return (
    <div className="space-y-4 rounded-xl border border-brand-500/50 bg-ink-900 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-xl text-ink-50">
          Modifier : {rule.label}
        </h2>
        <Link href="/admin/tarifs" className="text-sm text-ink-300 hover:text-brand-400">
          Annuler
        </Link>
      </div>

      <form action={formAction} className="space-y-4">
        <input type="hidden" name="ruleId" value={rule.id} />

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1.5">
            <span className="text-sm text-ink-100">Libelle</span>
            <input name="label" required defaultValue={rule.label} className={inputClass} />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm text-ink-100">Type de billet</span>
            <select
              name="ticketTypeId"
              required
              defaultValue={rule.ticketTypeId}
              className={inputClass}
            >
              {ticketTypes.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-sm text-ink-100">Prix (FCFA)</span>
            <input
              type="number"
              name="amount"
              min={0}
              step={100}
              required
              defaultValue={rule.amount}
              className={inputClass}
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm text-ink-100">Priorite</span>
            <input
              type="number"
              name="priority"
              defaultValue={rule.priority}
              className={inputClass}
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm text-ink-100">Cinema</span>
            <select name="cinemaId" defaultValue={rule.cinemaId ?? ""} className={inputClass}>
              <option value="">Tous</option>
              {cinemas.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-sm text-ink-100">Film</span>
            <select name="movieId" defaultValue={rule.movieId ?? ""} className={inputClass}>
              <option value="">Tous</option>
              {movies.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-sm text-ink-100">Categorie</span>
            <select
              name="seatCategoryId"
              defaultValue={rule.seatCategoryId ?? ""}
              className={inputClass}
            >
              <option value="">Toutes</option>
              {categories.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1.5">
              <span className="text-sm text-ink-100">De</span>
              <input
                type="time"
                name="startTime"
                defaultValue={rule.startTime}
                className={inputClass}
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-sm text-ink-100">A</span>
              <input
                type="time"
                name="endTime"
                defaultValue={rule.endTime}
                className={inputClass}
              />
            </label>
          </div>
        </div>

        <fieldset>
          <legend className="mb-2 text-sm text-ink-100">
            Jours concernes (aucun coche = tous les jours)
          </legend>
          <div className="flex flex-wrap gap-3">
            {DAY_NAMES.map((name, index) => (
              <label key={index} className="flex items-center gap-1.5 text-sm text-ink-200">
                <input
                  type="checkbox"
                  name="daysOfWeek"
                  value={index}
                  defaultChecked={rule.daysOfWeek.includes(index)}
                  className="h-4 w-4 accent-brand-500"
                />
                {name}
              </label>
            ))}
          </div>
        </fieldset>

        <FormFeedback state={state} />
        <SubmitButton label="Enregistrer la regle" pendingLabel="Enregistrement..." />
      </form>

      <form
        action={deleteRule}
        onSubmit={(e) => {
          if (!window.confirm(`Supprimer la regle "${rule.label}" ?`)) e.preventDefault();
        }}
        className="border-t border-ink-800 pt-4"
      >
        <input type="hidden" name="ruleId" value={rule.id} />
        <p className="mb-2 text-xs text-ink-400">
          Les billets deja vendus gardent leur prix. Pour suspendre une regle
          sans la perdre, desactivez-la plutot.
        </p>
        <SubmitButton
          label="Supprimer la regle"
          pendingLabel="Suppression..."
          variant="danger"
          size="sm"
        />
      </form>
    </div>
  );
}
