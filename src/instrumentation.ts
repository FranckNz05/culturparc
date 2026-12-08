/**
 * Fuseau horaire du serveur.
 *
 * Tout le code raisonne en heure locale (getHours, setHours) : une seance de
 * 19h00 doit s'afficher 19h00. Sur Render, la variable TZ suffisait. Vercel
 * reserve TZ et execute les fonctions en UTC : on fixe donc le fuseau ici,
 * avant la premiere requete. Node applique un changement de process.env.TZ
 * immediatement.
 */
export function register() {
  process.env.TZ = process.env.APP_TIMEZONE || "Africa/Brazzaville";
}
