"use client";

import { useActionState } from "react";
import {
  adminInputClass as inputClass,
  FormFeedback,
  SubmitButton,
} from "@/components/admin/form-feedback";
import { MediaField } from "@/components/media-field";
import { deleteMovie, updateMovie, type MovieState } from "./actions";

export interface EditableMovie {
  id: string;
  title: string;
  durationMin: number;
  director: string | null;
  synopsis: string | null;
  cast: string[];
  /** "AAAA-MM-JJ" ou chaine vide. */
  releaseDate: string;
  minAge: number;
  status: string;
  featured: boolean;
  posterUrl: string | null;
  trailerUrl: string | null;
  previewVideoUrl: string | null;
}

export function EditMovieForm({ movie }: { movie: EditableMovie }) {
  const [state, formAction] = useActionState<MovieState, FormData>(updateMovie, {});

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="movieId" value={movie.id} />

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1.5 sm:col-span-2">
          <span className="text-sm text-ink-100">Titre</span>
          <input name="title" required defaultValue={movie.title} className={inputClass} />
        </label>

        <label className="space-y-1.5">
          <span className="text-sm text-ink-100">Duree (minutes)</span>
          <input
            type="number"
            name="durationMin"
            min={1}
            max={600}
            required
            defaultValue={movie.durationMin}
            className={inputClass}
          />
        </label>

        <label className="space-y-1.5">
          <span className="text-sm text-ink-100">Sortie</span>
          <input
            type="date"
            name="releaseDate"
            defaultValue={movie.releaseDate}
            className={inputClass}
          />
        </label>

        <label className="space-y-1.5">
          <span className="text-sm text-ink-100">Realisateur</span>
          <input
            name="director"
            defaultValue={movie.director ?? ""}
            className={inputClass}
          />
        </label>

        <label className="space-y-1.5">
          <span className="text-sm text-ink-100">Age minimum</span>
          <select name="minAge" defaultValue={String(movie.minAge)} className={inputClass}>
            <option value="0">Tout public</option>
            <option value="12">-12 ans</option>
            <option value="16">-16 ans</option>
            <option value="18">-18 ans</option>
          </select>
        </label>

        <label className="space-y-1.5">
          <span className="text-sm text-ink-100">Statut</span>
          <select name="status" defaultValue={movie.status} className={inputClass}>
            <option value="NOW_SHOWING">A l&apos;affiche</option>
            <option value="COMING_SOON">Prochainement</option>
            <option value="DRAFT">Brouillon</option>
            <option value="ARCHIVED">Archive</option>
          </select>
        </label>

        <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink-100">
          <input
            type="checkbox"
            name="featured"
            defaultChecked={movie.featured}
            className="h-4 w-4 accent-brand-500"
          />
          Mis en avant sur l&apos;accueil
        </label>

        <label className="space-y-1.5 sm:col-span-2">
          <span className="text-sm text-ink-100">Acteurs (separes par des virgules)</span>
          <input
            name="cast"
            defaultValue={movie.cast.join(", ")}
            className={inputClass}
          />
        </label>

        <label className="space-y-1.5 sm:col-span-2">
          <span className="text-sm text-ink-100">Synopsis</span>
          <textarea
            name="synopsis"
            rows={3}
            defaultValue={movie.synopsis ?? ""}
            className={inputClass}
          />
        </label>

        <MediaField
          label="Affiche"
          name="poster"
          accept="image/jpeg,image/png,image/webp,image/avif"
          currentUrl={movie.posterUrl}
          hint="Laisser tel quel pour conserver l'affiche actuelle"
        />

        <div className="space-y-2">
          <MediaField
            label="Bande-annonce"
            name="trailer"
            accept="video/mp4,video/webm,video/quicktime"
            currentUrl={movie.trailerUrl}
          />
          {movie.trailerUrl && (
            <label className="flex items-center gap-2 text-xs text-ink-300">
              <input type="checkbox" name="removeTrailer" className="h-4 w-4 accent-brand-500" />
              Retirer la bande-annonce
            </label>
          )}
        </div>

        <div className="space-y-2">
          <MediaField
            label="Extrait au survol"
            name="previewVideo"
            accept="video/mp4,video/webm"
            currentUrl={movie.previewVideoUrl}
          />
          {movie.previewVideoUrl && (
            <label className="flex items-center gap-2 text-xs text-ink-300">
              <input
                type="checkbox"
                name="removePreviewVideo"
                className="h-4 w-4 accent-brand-500"
              />
              Retirer l&apos;extrait
            </label>
          )}
        </div>
      </div>

      <FormFeedback state={state} />
      <SubmitButton label="Enregistrer" pendingLabel="Enregistrement..." />
    </form>
  );
}

export function DeleteMovieForm({ movieId, title }: { movieId: string; title: string }) {
  const [state, formAction] = useActionState<MovieState, FormData>(deleteMovie, {});

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm(`Supprimer definitivement "${title}" du catalogue ?`)) {
          e.preventDefault();
        }
      }}
      className="space-y-2"
    >
      <input type="hidden" name="movieId" value={movieId} />
      <SubmitButton
        label="Supprimer le film"
        pendingLabel="Suppression..."
        variant="danger"
        size="sm"
      />
      <FormFeedback state={state} />
    </form>
  );
}
