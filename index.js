import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  downloadMediaMessage,
  Browsers,
} from '@whiskeysockets/baileys'
import pino from 'pino'
import readline from 'readline'
import { spawn } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import crypto from 'crypto'
import webp from 'node-webpmux'

// ================== PENGATURAN ==================
const PACK_DEFAULT = 'Stiker Bot'
const AUTHOR_DEFAULT = 'WA Bot'
const PREFIX = /^[.!#/]/ // prefix: . ! # /
// ================================================

const logger = pino({ level: 'silent' })
let nomor = (process.env.NOMOR || '').replace(/\D/g, '')

// ---------- Helper umum ----------
const tanya = (q) =>
  new Promise((res) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
    rl.question(q, (a) => {
      rl.close()
      res(a.trim())
    })
  })

const tmp = (ext) => path.join(os.tmpdir(), `${crypto.randomBytes(6).toString('hex')}.${ext}`)
const hapus = (...files) => files.forEach((f) => fs.rmSync(f, { force: true }))

function ffmpeg(args) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-y', '-loglevel', 'error', ...args])
    let err = ''
    p.stderr.on('data', (d) => (err += d))
    p.on('error', () => reject(new Error('ffmpeg belum terinstall. Jalankan: pkg install ffmpeg')))
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(err || 'ffmpeg gagal'))))
  })
}

// ---------- Stiker ----------
async function tambahExif(buf, pack, author) {
  try {
    const img = new webp.Image()
    await img.load(buf)
    const json = {
      'sticker-pack-id': crypto.randomBytes(16).toString('hex'),
      'sticker-pack-name': pack,
      'sticker-pack-publisher': author,
      emojis: ['😀'],
    }
    const exifAttr = Buffer.from([
      0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00,
    ])
    const jsonBuf = Buffer.from(JSON.stringify(json), 'utf-8')
    const exif = Buffer.concat([exifAttr, jsonBuf])
    exif.writeUIntLE(jsonBuf.length, 14, 4)
    img.exif = exif
    return await img.save(null)
  } catch (e) {
    console.error('Gagal menambah exif stiker:', e.message)
    return buf // tetap kirim stiker tanpa nama pack
  }
}

async function buatStiker(buffer, isVideo, pack, author) {
  const input = tmp('bin')
  const output = tmp('webp')
  fs.writeFileSync(input, buffer)
  try {
    const vf =
      'format=rgba,scale=512:512:force_original_aspect_ratio=decrease,' +
      'pad=512:512:(ow-iw)/2:(oh-ih)/2:color=black@0'
    const args = ['-i', input]
    if (isVideo) {
      args.push('-t', '8', '-vf', `fps=10,${vf}`, '-loop', '0', '-an', '-q:v', '45')
    } else {
      args.push('-vf', vf, '-frames:v', '1', '-q:v', '70')
    }
    args.push('-c:v', 'libwebp', '-compression_level', '6', output)
    await ffmpeg(args)
    return await tambahExif(fs.readFileSync(output), pack, author)
  } finally {
    hapus(input, output)
  }
}

// ---------- Audio ----------
async function keMp3(buffer) {
  const input = tmp('bin')
  const output = tmp('mp3')
  fs.writeFileSync(input, buffer)
  try {
    await ffmpeg(['-i', input, '-vn', '-ac', '2', '-b:a', '128k', output])
    return fs.readFileSync(output)
  } finally {
    hapus(input, output)
  }
}

async function keVN(buffer) {
  const input = tmp('bin')
  const output = tmp('ogg')
  fs.writeFileSync(input, buffer)
  try {
    await ffmpeg(['-i', input, '-vn', '-c:a', 'libopus', '-b:a', '64k', '-ac', '1', '-f', 'ogg', output])
    return fs.readFileSync(output)
  } finally {
    hapus(input, output)
  }
}

// ---------- Stiker Audio (video kotak + suara) ----------
async function buatVideoKotak(buffer) {
  const input = tmp('bin')
  const output = tmp('mp4')
  fs.writeFileSync(input, buffer)
  try {
    await ffmpeg([
      '-i', input,
      '-t', '10',
      '-vf',
      'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=white,format=yuv420p',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28',
      '-c:a', 'aac', '-b:a', '96k',
      '-movflags', '+faststart',
      output,
    ])
    return fs.readFileSync(output)
  } finally {
    hapus(input, output)
  }
}

// ---------- Baca pesan & media ----------
function unwrap(msg) {
  let x = msg
  while (x) {
    if (x.ephemeralMessage) x = x.ephemeralMessage.message
    else if (x.viewOnceMessage) x = x.viewOnceMessage.message
    else if (x.viewOnceMessageV2) x = x.viewOnceMessageV2.message
    else if (x.documentWithCaptionMessage) x = x.documentWithCaptionMessage.message
    else break
  }
  return x || {}
}

const MEDIA = ['imageMessage', 'videoMessage', 'audioMessage', 'stickerMessage']

// Cari media di pesan itu sendiri (kirim + caption) atau di pesan yang di-reply
function cariMedia(m) {
  const msg = unwrap(m.message)
  const own = MEDIA.find((t) => msg[t])
  if (own) return { type: own, message: m }

  const ctx = msg.extendedTextMessage?.contextInfo
  const q = unwrap(ctx?.quotedMessage)
  const qt = MEDIA.find((t) => q[t])
  if (qt) {
    return {
      type: qt,
      message: {
        key: { remoteJid: m.key.remoteJid, id: ctx.stanzaId, participant: ctx.participant },
        message: ctx.quotedMessage,
      },
    }
  }
  return null
}

const MENU = `*📌 MENU BOT*

*Stiker*
• .s / .stiker → gambar/video jadi stiker
  (kirim dengan caption .s atau reply medianya)
• .s nama|author → stiker dengan nama pack sendiri

*Audio*
• .audio → video/voice note jadi MP3
• .vn → audio/video jadi voice note

*Stiker Audio*
• .stikeraudio / .sa → reply video, jadi video kotak
  yang ada suaranya (maks 10 detik)

*Lainnya*
• .ping → cek bot hidup
• .menu → tampilkan menu ini`

// ---------- Handler perintah ----------
async function handle(sock, m) {
  const jid = m.key.remoteJid
  const msg = unwrap(m.message)
  const text =
    msg.conversation ||
    msg.extendedTextMessage?.text ||
    msg.imageMessage?.caption ||
    msg.videoMessage?.caption ||
    ''
  if (!PREFIX.test(text)) return

  const [cmd, ...args] = text.slice(1).trim().split(/\s+/)
  const command = (cmd || '').toLowerCase()
  const reply = (t) => sock.sendMessage(jid, { text: t }, { quoted: m })

  const ambilBuffer = (media) =>
    downloadMediaMessage(media.message, 'buffer', {}, { logger, reuploadRequest: sock.updateMediaMessage })

  switch (command) {
    case 'menu':
    case 'help':
      return reply(MENU)

    case 'ping':
      return reply('🏓 Pong! Bot aktif.')

    case 's':
    case 'stiker':
    case 'sticker': {
      const media = cariMedia(m)
      if (!media || !['imageMessage', 'videoMessage'].includes(media.type)) {
        return reply('Kirim gambar/video dengan caption .s atau reply gambar/video dengan .s')
      }
      await reply('⏳ Membuat stiker...')
      const [pack, author] = args.join(' ').split('|').map((s) => s.trim())
      const buf = await ambilBuffer(media)
      const stiker = await buatStiker(
        buf,
        media.type === 'videoMessage',
        pack || PACK_DEFAULT,
        author || AUTHOR_DEFAULT
      )
      return sock.sendMessage(jid, { sticker: stiker }, { quoted: m })
    }

    case 'audio':
    case 'mp3':
    case 'toaudio': {
      const media = cariMedia(m)
      if (!media || !['videoMessage', 'audioMessage'].includes(media.type)) {
        return reply('Reply video atau voice note dengan .audio')
      }
      await reply('⏳ Mengubah ke MP3...')
      const mp3 = await keMp3(await ambilBuffer(media))
      return sock.sendMessage(jid, { audio: mp3, mimetype: 'audio/mpeg' }, { quoted: m })
    }

    case 'stikeraudio':
    case 'sa': {
      const media = cariMedia(m)
      if (!media || media.type !== 'videoMessage') {
        return reply('Reply sebuah video dengan .stikeraudio (maks 10 detik)')
      }
      await reply('⏳ Membuat stiker audio...')
      const vid = await buatVideoKotak(await ambilBuffer(media))
      return sock.sendMessage(jid, { video: vid, mimetype: 'video/mp4' }, { quoted: m })
    }

    case 'vn':
    case 'tovn': {
      const media = cariMedia(m)
      if (!media || !['videoMessage', 'audioMessage'].includes(media.type)) {
        return reply('Reply video atau audio dengan .vn')
      }
      await reply('⏳ Mengubah ke voice note...')
      const ogg = await keVN(await ambilBuffer(media))
      return sock.sendMessage(
        jid,
        { audio: ogg, mimetype: 'audio/ogg; codecs=opus', ptt: true },
        { quoted: m }
      )
    }
  }
}

// ---------- Koneksi WhatsApp ----------
async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('session')

  // Tanya nomor SEBELUM membuat koneksi, supaya koneksi tidak timeout saat kamu mengetik
  if (!state.creds.registered && !nomor) {
    nomor = (await tanya('Masukkan nomor WA (contoh 6281234567890): ')).replace(/\D/g, '')
  }

  const { version } = await fetchLatestBaileysVersion()

  const sock = makeWASocket({
    version,
    logger,
    auth: state,
    browser: Browsers.ubuntu('Chrome'),
    printQRInTerminal: false,
    markOnlineOnConnect: false,
  })

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
    if (connection === 'open') console.log('\n✅ Bot terhubung ke WhatsApp!\n')
    if (connection === 'close') {
      const status = lastDisconnect?.error?.output?.statusCode
      if (status === DisconnectReason.loggedOut) {
        console.log('❌ Sesi logout. Hapus folder "session" lalu jalankan ulang.')
        process.exit(1)
      }
      console.log('🔄 Koneksi putus, menyambung ulang...')
      setTimeout(start, 3000)
    }
  })

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return
    for (const m of messages) {
      try {
        if (!m.message || m.key.remoteJid === 'status@broadcast') continue
        const ts = Number(String(m.messageTimestamp))
        if (ts && Date.now() / 1000 - ts > 60) continue // abaikan pesan lama
        await handle(sock, m)
      } catch (e) {
        console.error('Error:', e.message)
        sock
          .sendMessage(m.key.remoteJid, { text: `⚠️ Gagal: ${e.message}` }, { quoted: m })
          .catch(() => {})
      }
    }
  })

  // Pairing code (tanpa scan QR)
  if (!sock.authState.creds.registered) {
    let diminta = false
    const mintaKode = async () => {
      if (diminta) return
      diminta = true
      try {
        const kode = await sock.requestPairingCode(nomor)
        console.log(`\n🔑 KODE PAIRING: ${kode.match(/.{1,4}/g).join('-')}`)
        console.log('WhatsApp → Perangkat tertaut → Tautkan perangkat')
        console.log('→ "Tautkan dengan nomor telepon saja" → masukkan kode di atas.\n')
      } catch (e) {
        console.error('Gagal meminta kode pairing:', e.message)
      }
    }
    // Minta kode begitu server WhatsApp siap (event qr), cadangan: setelah 6 detik
    sock.ev.on('connection.update', ({ qr }) => {
      if (qr) mintaKode()
    })
    setTimeout(mintaKode, 6000)
  }
}

process.on('uncaughtException', (e) => console.error('uncaughtException:', e.message))
process.on('unhandledRejection', (e) => console.error('unhandledRejection:', e?.message || e))

start()
