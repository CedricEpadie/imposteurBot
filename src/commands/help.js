// /aide : la liste des commandes du bot (texte). Les règles du jeu sont dans /regles.
import { config } from '../config.js'
import { say } from '../whatsapp/messenger.js'

const P = config.prefix

export const commandsText = () =>
  `🕵️ *L’IMPOSTEUR — les commandes*\n\n` +
  `🎮 *Jouer*\n` +
  `▫️ *${P}imposteur* : ouvre une partie • *${P}imposteur join* (ou *${P}join*) : la rejoindre • *${P}imposteur go* : la lancer\n` +
  `▫️ *${P}imposteur mot* (en privé au bot) : retrouver ton rôle si tu ne l’as pas reçu\n` +
  `▫️ *${P}imposteur etat* : où en est la partie • *${P}imposteur vote* : passer au vote (lanceur) • *${P}imposteur stop* : arrêter la partie\n` +
  `▫️ *${P}imposteur mode* / *format* : changer le mode ou le format • *${P}imposteur packs* : packs de mots (foot, musique, Yaoundé, Douala…)\n` +
  `▫️ *${P}revanche* : rejouer avec les mêmes joueurs\n\n` +
  `🏆 *Classements et stats*\n` +
  `▫️ *${P}top* : classement de la semaine (*${P}top global* : depuis le début) • *${P}top imposteur* / *${P}top civils* : meilleurs par camp\n` +
  `▫️ *${P}stats* : tes statistiques (*${P}stats global*) • *${P}defis* : défis de la semaine\n` +
  `▫️ *${P}saison* : classement de la saison (4 semaines) • *${P}records* : panthéon du groupe • *${P}versus @joueur* : duel entre deux joueurs\n▫️ *${P}groupe* : la carte d’identité du groupe • *${P}prestige* : repartir de zéro dès le niveau 20, avec une étoile\n\n` +
  `🔮 *Spectateurs*\n` +
  `▫️ *${P}pari @joueur* : devine l’imposteur sans jouer • *${P}pari civils* / *${P}pari imposteur* : mise sur le camp gagnant • *${P}voyants* : classement des voyants (série « Œil de lynx »)\n\n` +
  `📖 *${P}regles* : la carte des règles du jeu\n` +
  `🔧 Admin : *${P}imposteur ajouter* (mots) • *${P}imposteur reset* (effacer les scores)`

export default {
  name: 'aide',
  aliases: ['help', 'commandes'],
  shortcut: true,
  async run({ chat }) {
    await say(chat, commandsText())
  },
}
