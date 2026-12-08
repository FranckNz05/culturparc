import { revalidatePath } from "next/cache";
import Link from "next/link";
import { requirePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { requirePagePermission } from "@/lib/permissions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Poster } from "@/components/poster";
import { formatDuration, slugify } from "@/lib/utils";
import { MediaField } from "@/components/media-field";
import { MediaUploadError, resolveMediaInput } from "@/lib/media";
import { DeleteMovieForm, EditMovieForm } from "./movie-forms";

/** Date au format du champ <input type="date">, en heure locale. */
function toDateInput(date: Date | null): string {
  if (!date) return "";
  const m = (date.getMonth() + 1).toString().padStart(2, "0");
  const d = date.getDate().toString().padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

export const dynamic = "force-dynamic";

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Brouillon",
  COMING_SOON: "Prochainement",
  NOW_SHOWING: "A l'affiche",
  ARCHIVED: "Archive",
};

async function createMovie(formData: FormData) {
  "use server";

  const access = await requirePermission("FILMS");
  if (!access) return;

  const title = String(formData.get("title") ?? "").trim();
  const durationMin = Number(formData.get("durationMin") ?? 0);

  if (!title || !Number.isFinite(durationMin) || durationMin <= 0) return;

  // Le slug alimente l'URL publique : il doit rester unique meme si deux films
  // portent le meme titre a quelques annees d'intervalle.
  const base = slugify(title);
  let slug = base;
  let suffix = 2;
  while (await prisma.movie.findUnique({ where: { slug } })) {
    slug = `${base}-${suffix++}`;
  }

  let posterUrl: string | null;
  let trailerUrl: string | null;
  let previewVideoUrl: string | null;

  try {
    // Un fichier televerse l'emporte sur l'URL saisie.
    [posterUrl, trailerUrl, previewVideoUrl] = await Promise.all([
      resolveMediaInput({
        file: formData.get("posterFile") as File | null,
        url: String(formData.get("posterUrl") ?? ""),
        kind: "IMAGE",
      }),
      resolveMediaInput({
        file: formData.get("trailerFile") as File | null,
        url: String(formData.get("trailerUrl") ?? ""),
        kind: "VIDEO",
      }),
      resolveMediaInput({
        file: formData.get("previewVideoFile") as File | null,
        url: String(formData.get("previewVideoUrl") ?? ""),
        kind: "VIDEO",
      }),
    ]);
  } catch (error) {
    if (error instanceof MediaUploadError) {
      console.error("Televersement refuse", error.message);
      return;
    }
    throw error;
  }

  await prisma.movie.create({
    data: {
      title,
      slug,
      durationMin: Math.round(durationMin),
      synopsis: String(formData.get("synopsis") ?? "").trim() || null,
      director: String(formData.get("director") ?? "").trim() || null,
      posterUrl,
      trailerUrl,
      previewVideoUrl,
      minAge: Number(formData.get("minAge") ?? 0),
      status: String(formData.get("status") ?? "DRAFT") as "DRAFT",
    },
  });

  revalidatePath("/admin/films");
  revalidatePath("/films");
}

async function toggleStatus(formData: FormData) {
  "use server";

  const access = await requirePermission("FILMS");
  if (!access) return;

  const id = String(formData.get("movieId") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!id || !status) return;

  await prisma.movie.update({
    where: { id },
    data: { status: status as "NOW_SHOWING" },
  });

  revalidatePath("/admin/films");
  revalidatePath("/films");
}

const inputClass =
  "w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-sm text-ink-50 " +
  "focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";

export default async function MoviesAdminPage() {
  await requirePagePermission("FILMS");
  const movies = await prisma.movie.findMany({
    include: {
      _count: { select: { showtimes: { where: { startsAt: { gte: new Date() } } } } },
    },
    orderBy: [{ status: "asc" }, { title: "asc" }],
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl text-ink-50">Films</h1>
        <p className="mt-1 text-sm text-ink-300">
          {movies.length} film{movies.length > 1 ? "s" : ""} au catalogue.
        </p>
      </div>

      <form
        action={createMovie}
        encType="multipart/form-data"
        className="space-y-4 rounded-xl border border-ink-700 bg-ink-900 p-5"
      >
        <h2 className="font-display text-xl text-ink-50">Ajouter un film</h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1.5">
            <span className="text-sm text-ink-100">Titre</span>
            <input name="title" required className={inputClass} />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm text-ink-100">Duree (minutes)</span>
            <input
              type="number"
              name="durationMin"
              min={1}
              max={600}
              required
              className={inputClass}
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm text-ink-100">Realisateur</span>
            <input name="director" className={inputClass} />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm text-ink-100">Age minimum</span>
            <select name="minAge" className={inputClass} defaultValue="0">
              <option value="0">Tout public</option>
              <option value="12">-12 ans</option>
              <option value="16">-16 ans</option>
              <option value="18">-18 ans</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-sm text-ink-100">Statut</span>
            <select name="status" className={inputClass} defaultValue="NOW_SHOWING">
              <option value="NOW_SHOWING">A l&apos;affiche</option>
              <option value="COMING_SOON">Prochainement</option>
              <option value="DRAFT">Brouillon</option>
            </select>
          </label>

          <MediaField
            label="Affiche du film"
            name="poster"
            accept="image/jpeg,image/png,image/webp,image/avif"
            urlPlaceholder="https://.../affiche.jpg"
            hint="Fichier JPEG, PNG ou WebP, 5 Mo maximum"
          />

          <MediaField
            label="Bande-annonce"
            name="trailer"
            accept="video/mp4,video/webm,video/quicktime"
            urlPlaceholder="https://www.youtube.com/watch?v=..."
            hint="Lien YouTube ou Vimeo, ou fichier video de 25 Mo maximum"
          />

          <MediaField
            label="Extrait au survol"
            name="previewVideo"
            accept="video/mp4,video/webm"
            urlPlaceholder="https://.../extrait.mp4"
            hint="Video courte et muette, jouee sur l&apos;affiche au survol"
          />

          <label className="space-y-1.5 sm:col-span-2 lg:col-span-3">
            <span className="text-sm text-ink-100">Synopsis</span>
            <textarea name="synopsis" rows={3} className={inputClass} />
          </label>
        </div>

        <Button type="submit">Ajouter le film</Button>
      </form>

      <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {movies.map((movie) => (
          <div
            key={movie.id}
            className="rounded-xl border border-ink-700 bg-ink-900"
          >
          <div className="flex gap-4 p-4">
            <Poster
              src={movie.posterUrl}
              title={movie.title}
              sizes="72px"
              className="aspect-2/3 w-16 shrink-0"
            />

            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <Link
                  href={`/films/${movie.slug}`}
                  className="line-clamp-2 font-medium text-ink-50 hover:text-brand-400"
                >
                  {movie.title}
                </Link>
                <p className="text-xs text-ink-400">
                  {formatDuration(movie.durationMin)} &middot;{" "}
                  {movie._count.showtimes} seance
                  {movie._count.showtimes > 1 ? "s" : ""} a venir
                </p>
              </div>

              <Badge tone={movie.status === "NOW_SHOWING" ? "brand" : "outline"}>
                {STATUS_LABELS[movie.status] ?? movie.status}
              </Badge>

              <form action={toggleStatus} className="flex gap-1">
                <input type="hidden" name="movieId" value={movie.id} />
                <select
                  name="status"
                  defaultValue={movie.status}
                  className="flex-1 rounded border border-ink-600 bg-ink-850 px-2 py-1 text-xs text-ink-100"
                  aria-label={`Statut de ${movie.title}`}
                >
                  <option value="NOW_SHOWING">A l&apos;affiche</option>
                  <option value="COMING_SOON">Prochainement</option>
                  <option value="DRAFT">Brouillon</option>
                  <option value="ARCHIVED">Archive</option>
                </select>
                <Button type="submit" variant="secondary" size="sm">
                  OK
                </Button>
              </form>
            </div>
          </div>

          <details className="border-t border-ink-800">
            <summary className="cursor-pointer select-none px-4 py-2 text-sm text-ink-300 hover:text-brand-400">
              Modifier ou supprimer
            </summary>
            <div className="space-y-6 px-4 pb-4 pt-2">
              <EditMovieForm
                movie={{
                  id: movie.id,
                  title: movie.title,
                  durationMin: movie.durationMin,
                  director: movie.director,
                  synopsis: movie.synopsis,
                  cast: movie.cast,
                  releaseDate: toDateInput(movie.releaseDate),
                  minAge: movie.minAge,
                  status: movie.status,
                  featured: movie.featured,
                  posterUrl: movie.posterUrl,
                  trailerUrl: movie.trailerUrl,
                  previewVideoUrl: movie.previewVideoUrl,
                }}
              />
              <div className="border-t border-ink-800 pt-4">
                <p className="mb-2 text-xs text-ink-400">
                  Un film qui a deja des seances ne peut pas etre supprime :
                  archivez-le pour le retirer du site.
                </p>
                <DeleteMovieForm movieId={movie.id} title={movie.title} />
              </div>
            </div>
          </details>
          </div>
        ))}
      </div>
    </div>
  );
}
