"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { MediaUploadError, resolveMediaInput } from "@/lib/media";

export interface MovieState {
  error?: string;
  success?: string;
}

const movieSchema = z.object({
  movieId: z.string().min(1),
  title: z.string().trim().min(1, "Indiquez le titre."),
  durationMin: z.coerce
    .number()
    .int()
    .min(1, "La duree doit etre positive.")
    .max(600, "Duree trop longue."),
  director: z.string().trim().optional(),
  synopsis: z.string().trim().optional(),
  cast: z.string().trim().optional(),
  releaseDate: z.string().trim().optional(),
  minAge: z.coerce.number().int().min(0).max(18),
  status: z.enum(["DRAFT", "COMING_SOON", "NOW_SHOWING", "ARCHIVED"]),
});

function revalidateMovies(slug?: string) {
  revalidatePath("/admin/films");
  revalidatePath("/films");
  revalidatePath("/");
  if (slug) revalidatePath(`/films/${slug}`);
}

export async function updateMovie(
  _prev: MovieState,
  formData: FormData,
): Promise<MovieState> {
  const access = await requirePermission("FILMS");
  if (!access) return { error: "Acces refuse." };

  const parsed = movieSchema.safeParse({
    movieId: formData.get("movieId"),
    title: formData.get("title"),
    durationMin: formData.get("durationMin"),
    director: formData.get("director") ?? "",
    synopsis: formData.get("synopsis") ?? "",
    cast: formData.get("cast") ?? "",
    releaseDate: formData.get("releaseDate") ?? "",
    minAge: formData.get("minAge") ?? 0,
    status: formData.get("status"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Formulaire invalide." };
  }

  const input = parsed.data;
  const movie = await prisma.movie.findUnique({ where: { id: input.movieId } });
  if (!movie) return { error: "Film introuvable." };

  let posterUrl: string | null;
  let trailerUrl: string | null;
  let previewVideoUrl: string | null;

  try {
    [posterUrl, trailerUrl, previewVideoUrl] = await Promise.all([
      resolveMediaInput({
        file: formData.get("posterFile") as File | null,
        url: String(formData.get("posterUrl") ?? ""),
        kind: "IMAGE",
        current: movie.posterUrl,
      }),
      resolveMediaInput({
        file: formData.get("trailerFile") as File | null,
        url: String(formData.get("trailerUrl") ?? ""),
        kind: "VIDEO",
        current: formData.get("removeTrailer") ? null : movie.trailerUrl,
      }),
      resolveMediaInput({
        file: formData.get("previewVideoFile") as File | null,
        url: String(formData.get("previewVideoUrl") ?? ""),
        kind: "VIDEO",
        current: formData.get("removePreviewVideo") ? null : movie.previewVideoUrl,
      }),
    ]);
  } catch (error) {
    if (error instanceof MediaUploadError) return { error: error.message };
    throw error;
  }

  const releaseDate = input.releaseDate ? new Date(`${input.releaseDate}T00:00:00`) : null;

  // Le slug ne change pas avec le titre : les liens deja partages vers la
  // fiche du film doivent continuer a fonctionner.
  await prisma.movie.update({
    where: { id: movie.id },
    data: {
      title: input.title,
      durationMin: input.durationMin,
      director: input.director || null,
      synopsis: input.synopsis || null,
      cast: (input.cast ?? "")
        .split(",")
        .map((name) => name.trim())
        .filter(Boolean),
      releaseDate:
        releaseDate && !Number.isNaN(releaseDate.getTime()) ? releaseDate : null,
      minAge: input.minAge,
      status: input.status,
      featured: formData.get("featured") === "on",
      posterUrl,
      trailerUrl,
      previewVideoUrl,
    },
  });

  revalidateMovies(movie.slug);
  return { success: `${input.title} mis a jour.` };
}

/**
 * Supprime un film du catalogue.
 *
 * Refuse des qu'une seance existe, passee ou future : les seances portent les
 * reservations et les billets, qui doivent rester consultables. La base le
 * refuserait de toute facon (relation Restrict) ; on le dit clairement avant.
 */
export async function deleteMovie(
  _prev: MovieState,
  formData: FormData,
): Promise<MovieState> {
  const access = await requirePermission("FILMS");
  if (!access) return { error: "Acces refuse." };

  const id = String(formData.get("movieId") ?? "");
  const movie = await prisma.movie.findUnique({
    where: { id },
    include: { _count: { select: { showtimes: true } } },
  });

  if (!movie) return { error: "Film introuvable." };

  if (movie._count.showtimes > 0) {
    return {
      error:
        `Impossible : ${movie._count.showtimes} seance${movie._count.showtimes > 1 ? "s" : ""} ` +
        `programmee${movie._count.showtimes > 1 ? "s" : ""} pour ce film. Passez-le en ` +
        `"Archive" pour le retirer du site sans perdre l'historique, ou supprimez ` +
        `d'abord ses seances sans reservation.`,
    };
  }

  await prisma.movie.delete({ where: { id } });

  revalidateMovies(movie.slug);
  return { success: `${movie.title} supprime du catalogue.` };
}
