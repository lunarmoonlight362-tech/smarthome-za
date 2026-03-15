const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const pino = require('pino');
const path = require('path');
const qrcode = require('qrcode-terminal');
const { readSettings } = require('./server');
const handleFeatures = require('./feature');

let sock = null;
let retryCount = 0;
const MAX_RETRY = 5;

// Mengatur folder session auth baileys
const sessionPath = path.join(__dirname, 'database', 'session');

async function initWaBot() {
    console.log('[WA] Inisiasi Session Koneksi WHATSAPP...');
    const { state, saveCreds } = await useMultiFileAuthState(sessionPath);

    sock = makeWASocket({
        auth: state,
        // printQRInTerminal SUDAH DEPRECATED di Baileys terbaru, kita handle manual
        logger: pino({ level: 'silent' }),
        browser: ['Armbian STB IoT', 'Chrome', '1.0.0']
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;

        // Tampilkan QR Code di Terminal (cara baru, manual listener)
        if (qr) {
            retryCount = 0; // Reset retry saat QR muncul (artinya koneksi berhasil mulai)
            console.log('\n[WA] 📱 Scan QR Code ini dengan WhatsApp kamu (Linked Devices):');
            qrcode.generate(qr, { small: true });
        }

        if (connection === 'close') {
            const errCode = lastDisconnect?.error?.output?.statusCode;
            const shouldReconnect = errCode !== DisconnectReason.loggedOut;
            global.waConnected = false;

            if (!shouldReconnect) {
                console.log('[WA] ❌ Session logout. Hapus folder database/session dan restart.');
                return;
            }

            retryCount++;
            if (retryCount > MAX_RETRY) {
                console.log(`[WA] ⛔ Gagal reconnect setelah ${MAX_RETRY}x percobaan. WA dinonaktifkan sementara.`);
                console.log('[WA] Restart server (npm start) untuk mencoba kembali.');
                global.sendToAdminWA = async () => {}; // stub agar tidak error
                return;
            }

            const delay = retryCount * 5000; // Backoff: 5s, 10s, 15s...
            console.log(`[WA] ⚠️  Koneksi terputus. Retry ke-${retryCount}/${MAX_RETRY} dalam ${delay/1000}s...`);
            setTimeout(() => initWaBot(), delay);

        } else if (connection === 'open') {
            retryCount = 0; // Reset retry kalau berhasil konek
            console.log('[WA] ✅ BERHASIL TERHUBUNG KE WHATSAPP!');
            global.waConnected = true;
        } else if (connection === 'connecting') {
            console.log('[WA] 🔄 Menghubungkan ke WhatsApp...');
        }
    });

    sock.ev.on('messages.upsert', async (m) => {
        const msg = m.messages[0];
        if (!msg.message || msg.key.fromMe) return;

        // Ambil ID / No HP Pengirim
        let sender = msg.key.remoteJid;
        // Hanya memproses chat dari format group atau nomor pribadi,
        // di sini kita samarkan ID format baileys ke nomor aslinya 
        let rawNum = sender.split('@')[0];

        // Ambil isi text
        const textMessage = msg.message.conversation || msg.message.extendedTextMessage?.text;
        if (!textMessage) return;

        // Validasi Whitelist (Admin di Dashboard, format tanpa 0, ex 628123...)
        const settings = readSettings();
        if (!settings || !settings.whatsapp_whitelist.includes(rawNum)) {
            // Abaikan jika bukan no admin
            return;
        }

        // Feature / routing prefix handler ada di feature.js
        if(textMessage.startsWith('/')) {
            const reply = await handleFeatures(textMessage, 'whatsapp', rawNum);
            if (reply) {
                await sock.sendMessage(sender, { text: reply });
            }
        }
    });

    // Event Global untuk Blast Notifikasi ke WhatsApp
    global.sendToAdminWA = async (textMessage) => {
        const settings = readSettings();
        if(!settings || !sock || !global.waConnected) return;

        const admins = settings.whatsapp_whitelist;
        for (let num of admins) {
            // Kirim ke nomor tujuan
            await sock.sendMessage(`${num}@s.whatsapp.net`, { text: textMessage });
        }
    }
}

module.exports = { initWaBot };
