// Annonces envoyées à plusieurs groupes (nouveautés, fin de semaine, fin de saison, rappel du dimanche).
// `say` ne lève pas d'erreur : un envoi raté renvoie null. Une annonce n'est donc marquée « faite » que si elle est vraiment partie,
// sinon elle est retentée à la prochaine vérification (toutes les 30 min), et un groupe en échec n'empêche jamais les suivants.
import { sleep, jitterMs } from '../core/utils.js'

export const MAX_TRIES = 6 // au-delà, on arrête d'insister jusqu'au prochain redémarrage (bot retiré du groupe, par exemple)
const tries = new Map()

export const resetTries = () => tries.clear()

// Lance send() pour un groupe ; vrai seulement si le message est parti (send() renvoie une valeur « vraie » ou lève une erreur sinon).
export const deliver = async (group, label, send) => {
  const k = `${label}|${group}`
  const n = tries.get(k) || 0
  if (n >= MAX_TRIES) return false
  let ok = false
  try {
    ok = Boolean(await send())
  } catch (e) {
    console.warn(`[imposteur] ${label} : erreur pour ${group} :`, e.message)
  }
  if (ok) tries.delete(k)
  else {
    tries.set(k, n + 1)
    console.warn(`[imposteur] ${label} non envoyé à ${group} (essai ${n + 1}/${MAX_TRIES}), nouvel essai à la prochaine vérification`)
  }
  return ok
}

// Petite pause entre deux groupes (pas de rafale d'envois)
export const betweenGroups = (pause) => (pause ? sleep(jitterMs(3, 8)) : undefined)
