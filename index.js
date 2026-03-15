// Inisialisasi Environment jika diperlukan
// require('dotenv').config();

const { initServer } = require('./server');

const { initWaBot } = require('./waApi');
const { initTeleBot } = require('./teleApi');

async function startApp() {
    console.log('=============================================');
    console.log('[SYSTEM] Memulai Smart Home System (Backend)');
    console.log('=============================================');
    
    // Inisialisasi Server Express & API
    initServer();

    try {
        await initWaBot();
    } catch (err) {
        console.error('[SYSTEM] Gagal inisialisasi WA Bot:', err);
    }

    try {
        await initTeleBot();
    } catch (err) {
        console.error('[SYSTEM] Gagal inisialisasi Telegram Bot:', err);
    }
}

startApp();
