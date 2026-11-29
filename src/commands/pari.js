// /pari @joueur : un spectateur (qui ne joue pas) parie sur l'imposteur pendant la partie. Il peut changer d'avis jusqu'au vote.
import { config } from '../config.js'
import { say } from '../whatsapp/messenger.js'
import { num, tag } from '../core/utils.js'
import { findPlayer } from '../game/players.js'
import { persistGame } from '../game/persistence.js'

const P = config.prefix
export const BET_PHASES = ['dm', 'ready', 'clues', 'between', 'discuss']

export default {
  name: 'pari',
  aliases: ['parier', 'bet'],
  shortcut: true,
  async run({ chat, me, game: g, mentioned }) {
    if (!g || !BET_PHASES.includes(g.phase)) return say(chat, `🔮 Les paris s’ouvrent quand une partie est lancée et se ferment au vote. Tu ne joues pas ? Tape *${P}pari @joueur* pour deviner l’imposteur.`)
    if (findPlayer(g, me.ids)) return say(chat, `🔮 Les paris sont réservés aux spectateurs : toi, tu joues ! Ton indice est ta meilleure arme. 😉`, [me.jid])
    const jids = [...new Set(mentioned)]
    if (jids.length !== 1) return say(chat, `🔮 *Pari* : *${P}pari @joueur* — tu désignes celui qui, selon toi, est l’imposteur. Si tu as raison, tu grimpes dans le classement des voyants (*${P}voyants*).`)
    const target = findPlayer(g, [num(jids[0])])
    if (!target) return say(chat, `🔮 ${tag(jids[0])} ne joue pas cette partie : parie sur l’un des joueurs.`, [jids[0]])
    g.bets ||= new Map()
    const key = num(me.jid)
    const had = g.bets.get(key)
    g.bets.set(key, { jid: me.jid, target: target.num })
    persistGame(g)
    await say(chat, `🔮 ${tag(me.jid)} ${had ? 'change son pari' : 'parie'} sur ${tag(target.jid)} ! Réponse à la fin de la partie.`, [me.jid, target.jid])
  },
}
