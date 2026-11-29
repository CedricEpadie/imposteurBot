// /saison : classement de la saison en cours (SEASON_WEEKS semaines) ; il repart de zéro à chaque saison, les stats à vie restent.
import { config } from '../config.js'
import { say } from '../whatsapp/messenger.js'
import { groupMentions } from '../whatsapp/members.js'
import { sayVisual } from '../render/svg.js'
import { rankingSvg } from '../render/ranking.js'
import { tag } from '../core/utils.js'
import { count } from '../game/wording.js'
import { seasonHeader } from '../game/saisons.js'
import { seasonProgress, seasonRanking, seasonLabel, seasonChampion } from '../storage/scores.js'

const MEDALS = ['🥇', '🥈', '🥉']

export default {
  name: 'saison',
  aliases: ['saisons', 'season'],
  shortcut: true,
  async run({ chat }) {
    const P = config.prefix
    const sp = seasonProgress()
    const head = seasonHeader()
    const last = sp.n > 1 ? seasonChampion(chat, sp.n - 1) : null
    const holder = last ? `\n👑 Champion en titre (saison ${sp.n - 1}) : ${tag(last.jid)}` : ''
    const rows = seasonRanking(chat, sp.n, 10)
    if (!rows.length) return say(chat, `${head}${holder}\n\n🆕 Personne n’a encore marqué cette saison : lancez une partie ! 🕵️ (*${P}top global* : depuis le début)`, last ? [last.jid] : [])
    const everyone = await groupMentions(chat, rows.map((r) => r.jid))
    await sayVisual(chat, {
      svg: () => rankingSvg(rows, { title: `SAISON ${sp.n}`, subtitle: `${seasonLabel(sp.n)} • semaine ${sp.week}/${sp.weeks}` }),
      caption: `${head}${holder}\n${P}top : la semaine • ${P}top global : depuis le début • ${P}stats : ton profil`,
      mentions: [...new Set([...everyone, ...(last ? [last.jid] : [])])],
      fallback: `${head}${holder}\n\n${rows.map((r, i) => `${MEDALS[i] || '▫️'} ${tag(r.jid)} — ${count(r.points, 'pt')} • ${count(r.wins, 'victoire')} / ${count(r.games, 'partie')}`).join('\n')}`,
      fallbackMentions: [...rows.map((r) => r.jid), ...(last ? [last.jid] : [])],
    })
  },
}
