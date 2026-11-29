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

// Rivalité de la période : le duo qui s'est le plus accusé (au moins 1 vote dans chaque sens, sinon au moins 3 votes à sens unique).
// Retourne { a, b, aToB, bToA } (numéros) ou null.
export const periodRivalry = (groupJid, { since = 0, until = 8.64e15 } = {}) => {
  const rows = getDb()
    .prepare('SELECT voter, target, COUNT(*) AS n FROM accusations WHERE group_jid = ? AND ts >= ? AND ts < ? GROUP BY voter, target')
    .all(groupJid, since, until)
  const dir = new Map(rows.map((r) => [`${r.voter}>${r.target}`, Number(r.n)]))
  let best = null
  for (const r of rows) {
    const aToB = dir.get(`${r.voter}>${r.target}`)
    const bToA = dir.get(`${r.target}>${r.voter}`) || 0
    if (r.voter > r.target && bToA) continue // paire mutuelle déjà vue dans l'autre sens
    const mutual = Math.min(aToB, bToA)
    const score = mutual * 100 + aToB + bToA
    if (!mutual && aToB < 3) continue
    if (!best || score > best.score) best = { a: r.voter, b: r.target, aToB, bToA, score }
  }
  return best && { a: best.a, b: best.b, aToB: best.aToB, bToA: best.bToA }
}
