const TelegramBot = require('node-telegram-bot-api');
const { readSettings } = require('./server');
const handleFeatures = require('./feature');

let bot = null;

/**
 * Membaca token telegram dari DB settings.
 * Token disimpan di database.json -> settings.telegram_token
 * Bisa diset via endpoint API Dashboard: POST /api/settings {telegram_token: "..."}
 */
function getToken() {
    const db = readDB();
    return db?.settings?.telegram_token || '';
}

async function initTeleBot() {
    const token = getToken();

    // Guard: Jangan start bot jika token belum diisi / masih kosong
    if (!token || token.length < 10) {
        console.log('[TELEGRAM] ⚠️  Token bot belum diset. Bot Telegram DILEWATI.');
        console.log('[TELEGRAM] Set token via file database/database.json atau endpoint /api/settings');
        
        // Global function stub agar tidak crash saat dipanggil tanpa bot aktif
        global.sendToAdminTelegram = () => {};
        global.sendPhotoToAdminTelegram = () => {};
        return;
    }

    console.log('[TELEGRAM] Inisialisasi Bot Polling...');
    try {
        // Hentikan bot lama jika ada (re-init saat token diubah)
        if (bot) {
            await bot.stopPolling();
            bot = null;
        }

        bot = new TelegramBot(token, { polling: true });

        // Tangkap error polling agar tidak crash seluruh proses
        bot.on('polling_error', (err) => {
            if (err.code === 'ETELEGRAM') {
                console.error('[TELEGRAM] ❌ Polling error (token salah/expired?):', err.message);
                bot.stopPolling();
            }
        });

        bot.on('message', async (msg) => {
            const chatId = msg.chat.id.toString();
            const text = msg.text;
            if (!text) return;

            const settings = readSettings();
            if (!settings || !settings.telegram_whitelist.includes(chatId)) {
                console.log(`[TELEGRAM] Abaikan pesan dari ${chatId} (Tidak masuk whitelist)`);
                return;
            }

            if (text.startsWith('/')) {
                const responseText = await handleFeatures(text, 'telegram', chatId);
                if (responseText) bot.sendMessage(chatId, responseText, { parse_mode: 'Markdown' }).catch(() => bot.sendMessage(chatId, responseText));
            }
        });

        // Global helpers untuk kirim notif dari event bell / tamu
        global.sendToAdminTelegram = (message) => {
            if (!bot) return;
            const settings = readSettings();
            if (!settings) return;
            settings.telegram_whitelist.forEach(adminId => {
                bot.sendMessage(adminId, message, { parse_mode: 'Markdown' }).catch(console.error);
            });
        };

        global.sendPhotoToAdminTelegram = (caption, photoPath) => {
            if (!bot) return;
            const settings = readSettings();
            if (!settings) return;
            settings.telegram_whitelist.forEach(adminId => {
                bot.sendPhoto(adminId, photoPath, { caption }).catch(console.error);
            });
        };

        console.log('[TELEGRAM] ✅ Bot berhasil aktif dan polling!');
    } catch (e) {
        console.error('[TELEGRAM] Gagal inisialisasi:', e.message);
    }
}

module.exports = { initTeleBot };
