// Groupes où le bot est présent (liste WhatsApp), mémorisée 10 minutes. Vide si WhatsApp ne répond pas.
import { getSocket } from './socket.js'

let cache = { at: 0, list: [] }

export const participatingGroups = async () => {
  if (Date.now() - cache.at < 10 * 60_000 && cache.list.length) return cache.list
  try {
    const all = await getSocket().groupFetchAllParticipating?.()
    const list = Object.keys(all || {}).filter((j) => j.endsWith('@g.us'))
    cache = { at: Date.now(), list }
    return list
  } catch (e) {
    console.warn('[imposteur] liste des groupes indisponible :', e.message)
    return cache.list
  }
}
