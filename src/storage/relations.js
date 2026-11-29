// Relations entre joueurs d'un groupe : qui vote contre qui, qui joue avec qui. Alimente les rivalités, les duos et la carte /versus.
import { getDb } from './db.js'

// Enregistre les votes d'une manche : pairs = [[numéro du votant, numéro du suspect]]
export const recordAccusations = (groupJid, gameId, pairs, ts = Date.now()) => {
  if (!pairs.length) return
  const db = getDb()
  const ins = db.prepare('INSERT INTO accusations (group_jid, game_id, voter, target, ts) VALUES (?, ?, ?, ?, ?)')
  db.exec('BEGIN')
  try {
    for (const [v, t] of pairs) ins.run(groupJid, gameId, v, t, ts)
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

// Nombre de votes de `voter` contre `target` (sans la partie `exceptGame`, pour savoir ce qui vient de changer)
export const accusationCount = (groupJid, voter, target, exceptGame = null) =>
  getDb()
    .prepare('SELECT COUNT(*) AS n FROM accusations WHERE group_jid = ? AND voter = ? AND target = ? AND game_id IS NOT ?')
    .get(groupJid, voter, target, exceptGame).n

// Total de votes émis par un joueur (pour savoir s'il « s'acharne » sur quelqu'un)
export const votesCast = (groupJid, voter, exceptGame = null) =>
  getDb().prepare('SELECT COUNT(*) AS n FROM accusations WHERE group_jid = ? AND voter = ? AND game_id IS NOT ?').get(groupJid, voter, exceptGame).n

// Parties jouées par les deux joueurs : { together, sameTeam, sameTeamWins, versus, aWinsVs, bWinsVs }
//  • sameTeam : même camp (deux civils, ou deux imposteurs) ; sameTeamWins : victoires du camp commun
//  • versus : l'un imposteur, l'autre civil ; aWinsVs / bWinsVs : qui a gagné ces parties
export const headToHead = (groupJid, a, b, exceptGame = null) => {
  const rows = getDb()
    .prepare(
      `SELECT x.role AS ra, y.role AS rb, x.won AS wa, y.won AS wb
       FROM results x JOIN results y ON x.game_id = y.game_id AND x.group_jid = y.group_jid
       WHERE x.group_jid = ? AND x.num = ? AND y.num = ? AND x.game_id IS NOT ?`
    )
    .all(groupJid, a, b, exceptGame)
  const out = { together: rows.length, sameTeam: 0, sameTeamWins: 0, versus: 0, aWinsVs: 0, bWinsVs: 0 }
  for (const r of rows) {
    if (r.ra === r.rb) {
      out.sameTeam++
      if (r.wa) out.sameTeamWins++
    } else {
      out.versus++
      if (r.wa) out.aWinsVs++
      if (r.wb) out.bWinsVs++
    }
  }
  return out
}

// Votes de a contre b et de b contre a
export const duelVotes = (groupJid, a, b, exceptGame = null) => ({
  aToB: accusationCount(groupJid, a, b, exceptGame),
  bToA: accusationCount(groupJid, b, a, exceptGame),
})
