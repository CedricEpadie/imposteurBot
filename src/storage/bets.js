// Paris des spectateurs : les membres qui ne jouent pas parient sur l'imposteur. Les gains ne touchent jamais les points des joueurs.
import { getDb } from './db.js'

// Enregistre les paris résolus d'une partie : bets = [{ num, jid, target, hit }]
export const recordBets = (groupJid, gameId, bets, ts = Date.now()) => {
  if (!bets.length) return
  const db = getDb()
  const ins = db.prepare('INSERT INTO bets (group_jid, game_id, num, jid, target, hit, ts) VALUES (?, ?, ?, ?, ?, ?, ?)')
  db.exec('BEGIN')
  try {
    for (const b of bets) ins.run(groupJid, gameId, b.num, b.jid, b.target, b.hit ? 1 : 0, ts)
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

// Classement des voyants : plus de bonnes devinettes d'abord, puis meilleur taux, puis moins de paris. `since`/`until` bornent la période.
export const seerRanking = (groupJid, { since = 0, until = Infinity } = {}, limit = 10) => {
  const rows = getDb()
    .prepare(
      `SELECT num, MAX(jid) AS jid, COUNT(*) AS bets, SUM(hit) AS hits FROM bets
       WHERE group_jid = ? AND ts >= ? AND ts < ? GROUP BY num`
    )
    .all(groupJid, since, until === Infinity ? Number.MAX_SAFE_INTEGER : until)
    .map((r) => ({ num: r.num, jid: r.jid, bets: Number(r.bets), hits: Number(r.hits), rate: Number(r.hits) / Number(r.bets) }))
  rows.sort((a, b) => b.hits - a.hits || b.rate - a.rate || a.bets - b.bets)
  return rows.slice(0, limit)
}
