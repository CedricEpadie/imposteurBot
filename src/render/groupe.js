// Carte d'identité du groupe (/groupe).
import { C, W } from './theme.js'
import { canvas, heading, t, rect, clip, fit } from './kit.js'
import { count } from '../game/wording.js'

const tile = (x, y, w, h, title, main, detail, color) =>
  rect(x, y, w, h, { r: 18, fill: C.panel }) +
  t(x + w / 2, y + 36, title, { size: 21, weight: 'bold', fill: color, anchor: 'middle' }) +
  t(x + w / 2, y + 88, main || '—', { size: fit(main || '—', w - 28, 36, 20, true), weight: 'bold', anchor: 'middle', maxW: w - 20 }) +
  t(x + w / 2, y + 122, detail || 'pas assez de données', { size: 20, fill: C.muted, anchor: 'middle', maxW: w - 20, minSize: 15 })

export const hourText = (h) => `${h} h – ${(h + 1) % 24} h`

// info = résultat de groupIdentity()
export const groupeSvg = (info) => {
  let y = 160
  let body = heading('CARTE D’IDENTITÉ', 'Votre groupe en un coup d’œil', C.gold, { y: 80 })
  body +=
    rect(36, y, W - 72, 150, { r: 22, fill: C.panel2, stroke: C.gold, sw: 3 }) +
    t(W / 2, y + 86, String(info.games), { size: 68, weight: 'bold', fill: C.gold, anchor: 'middle' }) +
    t(W / 2, y + 126, `${info.games > 1 ? 'parties jouées' : 'partie jouée'} · ${count(info.players, 'joueur')}`, { size: 24, fill: C.muted, anchor: 'middle', maxW: W - 120 })
  y += 170
  const tw = (W - 72 - 12) / 2
  const h = 146
  body +=
    tile(36, y, tw, h, 'IMPOSTEUR', `${info.impRate} %`, 'de victoires de l’imposteur', C.red) +
    tile(36 + tw + 12, y, tw, h, 'JOUR FAVORI', info.day && info.day.name, info.day && `${info.day.share} % des parties`, C.blue)
  y += h + 12
  body +=
    tile(36, y, tw, h, 'HEURE FAVORITE', info.hour && hourText(info.hour.from), info.hour && `${info.hour.share} % des parties`, C.green) +
    tile(36 + tw + 12, y, tw, h, 'PACK FAVORI', info.pack && clip(info.pack.plain, 14), info.pack && count(info.pack.games, 'partie'), C.gold)
  y += h + 12
  body += tile(36, y, W - 72, h, 'STYLE DOMINANT', info.style && info.style.nickname, info.style && `${count(info.style.players, 'joueur')} sur le groupe`, C.blue)
  y += h + 20
  return canvas(y, C.gold, body)
}
