// Connexion WhatsApp (Baileys) : QR / code de jumelage, reconnexion automatique, réception des messages.
import fs from 'node:fs'
import makeWASocket, {
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  fetchLatestWaWebVersion,
  Browsers,
} from '@whiskeysockets/baileys'
import pino from 'pino'
import qrcode from 'qrcode-terminal'
import { config } from '../config.js'
import { num } from '../core/utils.js'
import { setSocket } from './socket.js'
import { onMessage } from './messageHandler.js'
import { resumeGames } from '../game/resume.js'
import { reconnectPlan, backupAuthDir } from './session.js'
import { setConnected, downForMs } from '../core/heartbeat.js'
import { queueAlert, flushAlerts, appVersion } from '../core/alerts.js'

const { authDir, pairingNumber, prefix } = config
let pairingRequested = false
let resumed = false // les parties interrompues ne sont reprises qu’une fois par lancement du bot
let attempts = 0 // échecs de connexion consécutifs (délai croissant)
let generation = 0 // numéro de la connexion active : les événements d’une ancienne connexion sont ignorés
let reconnectTimer = null

// Relance la connexion dans `delayMs` ; si le démarrage échoue (réseau, fichiers de session…), on réessaie au lieu de rester déconnecté
const scheduleReconnect = (delayMs) =>
  setTimeout(() => {
    startConnection().catch((e) => {
      attempts++
      const wait = Math.min(60_000, 5_000 * attempts)
      console.error(`[imposteur] reconnexion impossible (${e.message}), nouvel essai dans ${Math.round(wait / 1000)} s`)
      clearTimeout(reconnectTimer)
      reconnectTimer = scheduleReconnect(wait)
    })
  }, delayMs)

// Version de WhatsApp Web annoncée à WhatsApp. WhatsApp refuse (erreur 405, aucun QR) une version trop ancienne ;
// la constante de Baileys peut être en retard, donc on interroge d’abord WhatsApp Web en direct, puis on se rabat sur Baileys.
const resolveWaVersion = async () => {
  try {
    const live = await fetchLatestWaWebVersion({ signal: AbortSignal.timeout(10_000) })
    if (live?.isLatest && Array.isArray(live.version)) {
      console.log(`[imposteur] version WhatsApp Web : ${live.version.join('.')}`)
      return live.version
    }
  } catch (e) {
    console.warn('Version WhatsApp Web en direct introuvable :', e.message)
  }
  try {
    const { version } = await fetchLatestBaileysVersion()
    return version
  } catch (e) {
    console.warn('Version WhatsApp Web introuvable, version par défaut utilisée :', e.message)
    return undefined
  }
}

export const startConnection = async () => {
  const { state, saveCreds } = await useMultiFileAuthState(authDir)

  const version = await resolveWaVersion()

  const current = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: 'silent' }),
    browser: Browsers.ubuntu('Chrome'),
    markOnlineOnConnect: false,
    syncFullHistory: false,
  })
  setSocket(current)
  const mine = ++generation

  current.ev.on('creds.update', saveCreds)

  current.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (mine !== generation) return
    if (qr) {
      if (pairingNumber && !state.creds.registered) {
        if (!pairingRequested) {
          pairingRequested = true
          try {
            const code = await current.requestPairingCode(pairingNumber)
            console.log(`\n🔗 Code de jumelage : ${code}\nWhatsApp → Appareils connectés → Connecter un appareil → Lier avec le numéro de téléphone.\n`)
          } catch (e) {
            pairingRequested = false
            console.error('Impossible d’obtenir le code de jumelage :', e.message)
          }
        }
      } else {
        console.log('\n📱 Scanne ce QR code avec WhatsApp → Appareils connectés :\n')
        qrcode.generate(qr, { small: true })
      }
    }

    if (connection === 'open') {
      pairingRequested = false
      attempts = 0
      const downMin = Math.round(downForMs() / 60_000)
      const firstOpen = !resumed
      setConnected(true)
      console.log(`✅ Bot connecté (${num(current.user?.id)}). Préfixe : ${prefix} • Rôles : ${config.roles.delivery}`)
      // Alertes aux admins : démarrage, ou retour après une coupure d'au moins 10 min
      if (firstOpen) queueAlert('start', `✅ L'Imposteur v${appVersion()} démarré et connecté.`, { cooldownMin: 0 })
      else if (downMin >= 10) queueAlert('back', `✅ Bot reconnecté après ${downMin} min de coupure.`, { cooldownMin: 0 })
      flushAlerts().catch(() => {})
      if (!resumed) {
        resumed = true
        resumeGames()
          .then((n) => n && console.log(`♻️ ${n} partie(s) reprise(s) après redémarrage`))
          .catch((e) => console.error('[imposteur] reprise des parties :', e))
      }
    }

    if (connection === 'close') {
      pairingRequested = false
      setConnected(false)
      const code = lastDisconnect?.error?.output?.statusCode
      const plan = reconnectPlan(code, attempts++)
      if (plan.relink) {
        const saved = backupAuthDir(authDir)
        console.error(`🔒 ${plan.note}. Session ${saved ? `sauvegardée dans ${saved} puis ` : ''}supprimée.`)
        fs.rmSync(authDir, { recursive: true, force: true })
        queueAlert('relink', '🔒 La session WhatsApp avait été invalidée (401) puis reliée : les parties en cours ont continué, mais vérifie que tout fonctionne.', { cooldownMin: 0 })
        attempts = 0
      } else {
        console.warn(`⚠️ ${plan.note} — reconnexion dans ${Math.round(plan.delayMs / 1000)} s (essai ${attempts})`)
      }
      clearTimeout(reconnectTimer)
      reconnectTimer = scheduleReconnect(plan.delayMs)
    }
  })

  current.ev.on('messages.upsert', async ({ messages, type }) => {
    if (mine !== generation || type !== 'notify') return
    for (const m of messages) {
      try {
        await onMessage(m)
      } catch (e) {
        console.error('[imposteur] erreur :', e)
      }
    }
  })
}
