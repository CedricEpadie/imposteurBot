// /voyants : classement des spectateurs qui devinent le plus souvent l'imposteur (semaine, ou « global »).
import { config } from '../config.js'
import { say } from '../whatsapp/messenger.js'
import { tag } from '../core/utils.js'
import { count } from '../game/wording.js'
import { seerRanking } from '../storage/bets.js'
import { weekKey, weekLabel, weekWindow } from '../storage/scores.js'
import { GLOBAL_WORDS } from './top.js'

const MEDALS = ['🥇', '🥈', '🥉']
export const seerLines = (rows) => rows.map((r, i) => `${MEDALS[i] || '▫️'} ${tag(r.jid)} — ${count(r.hits, 'bonne devinette')} sur ${count(r.bets, 'pari')} (${Math.round(r.rate * 100)} %)`)

export default {
  name: 'voyants',
  aliases: ['voyant', 'paris'],
  shortcut: true,
  async run({ chat, rest }) {
    const P = config.prefix
    const global = rest.some((w) => GLOBAL_WORDS.includes(w))
    const key = weekKey()
    const rows = seerRanking(chat, global ? {} : weekWindow(key))
    if (!rows.length) return say(chat, `🔮 Aucun pari ${global ? 'pour l’instant' : 'cette semaine'}. Tu ne joues pas ? Pendant une partie, tape *${P}pari @joueur* pour deviner l’imposteur !`)
    const head = global ? '🔮 *Voyants — depuis le début*' : `🔮 *Voyants de la semaine* (${weekLabel(key)})`
    await say(chat, `${head}\n\n${seerLines(rows).join('\n')}\n\n${global ? `${P}voyants : la semaine` : `${P}voyants global : depuis le début`} • *${P}pari @joueur* pendant une partie`, rows.map((r) => r.jid))
  },
}
