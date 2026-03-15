const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const axios = require('axios');

const app = express();
const PORT = 3333;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Setup folder public
app.use(express.static(path.join(__dirname, 'public')));

// Folder sampah
const sampahPath = path.join(__dirname, 'sampah');
if (!fs.existsSync(sampahPath)) {
    fs.mkdirSync(sampahPath, { recursive: true });
}
app.use('/sampah', express.static(sampahPath));

// Route /admin untuk memanggil dashboard.html
app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

const dbPath = path.join(__dirname, 'database', 'database.json');

function readDB() {
    try {
        const data = fs.readFileSync(dbPath, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        console.error('[ERROR] Gagal membaca database:', err);
        return null;
    }
}

function writeDB(data) {
    try {
        fs.writeFileSync(dbPath, JSON.stringify(data, null, 2), 'utf8');
    } catch (err) {
        console.error('[ERROR] Gagal menyimpan database:', err);
    }
}

const settingsPath = path.join(__dirname, 'database', 'settings.json');

function readSettings() {
    try {
        const data = fs.readFileSync(settingsPath, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        console.error('[ERROR] Gagal membaca settings:', err);
        return null;
    }
}

function writeSettings(data) {
    try {
        fs.writeFileSync(settingsPath, JSON.stringify(data, null, 2), 'utf8');
    } catch (err) {
        console.error('[ERROR] Gagal menyimpan settings:', err);
    }
}

// Global Variables (jika butuh import tele/wa via Event/Global Object)
// Hal ini agar circular dependency bisa dihindari, kita akan trigger ke global.botEmitter 
// jika diinisiasi. Nanti disetup d index.js

// ==========================================
// API UNTUK ESP (STATELESS) 
// ==========================================
app.get('/api/status', (req, res) => {
    const db = readDB();
    if (!db) return res.status(500).json({ error: 'Database error' });
    res.json({
        lampu_utama: db.lampu.utama.status,
        lampu_belajar: db.lampu.belajar.status,
        led_strip: db.led_strip
    });
});

app.post('/api/heartbeat', (req, res) => {
    const { device } = req.body;
    const db = readDB();
    if (db && db.health[device] !== undefined) {
        db.health[device].last_ping = Date.now();
        if (db.health[device].status !== 'Healthy') {
            console.log(`[SYSTEM] Perangkat ${device} KEMBALI ONLINE.`);
        }
        db.health[device].status = 'Healthy';
        writeDB(db);
        res.json({ success: true, message: `Heartbeat ${device} diterima` });
    } else {
        res.status(400).json({ error: 'Device tidak valid' });
    }
});

// ==========================================
// API UNTUK ADMIN DASHBOARD & WEB GUEST
// ==========================================
// Fetch Master Data untuk UI
app.get('/api/admin/status', (req, res) => {
    const db = readDB();
    if (!db) return res.status(500).json({ error: 'Database error' });
    
    // Inject status WA & Telegram Mock
    db.wa_status = global.waConnected ? 'Connected' : 'Disconnected';
    
    // Inject settings agar Dashboard tetap berjalan normal seperti sebelumnya
    db.settings = readSettings() || { whitelist: [] };
    // Kembalikan ke format array lama untuk dashboard HTML admin lama
    db.settings.whitelist = db.settings.telegram_whitelist || []; 
    
    res.json(db);
});

// Kontrol Lampu
app.post('/api/lampu', (req, res) => {
    const { device, status } = req.body; 
    const db = readDB();
    if (db && db.lampu[device] !== undefined) {
        db.lampu[device].status = status;
        writeDB(db);
        res.json({ success: true, message: `Lampu ${device} -> ${status ? 'ON' : 'OFF'}` });
    } else {
        res.status(400).json({ error: 'Device tidak valid' });
    }
});

// Kontrol LED RGB
app.post('/api/rgb', (req, res) => {
    const { r, g, b, status } = req.body; 
    const db = readDB();
    if (db) {
        if (r !== undefined) db.led_strip.r = parseInt(r, 10);
        if (g !== undefined) db.led_strip.g = parseInt(g, 10);
        if (b !== undefined) db.led_strip.b = parseInt(b, 10);
        if (status !== undefined) db.led_strip.status = status;
        writeDB(db);
        res.json({ success: true, message: 'Warna LED Strip diperbarui' });
    } else {
        res.status(500).json({ error: 'Database error' });
    }
});

// Setup Timer
app.post('/api/timer', (req, res) => {
    const { device, timer_on, timer_off, enabled } = req.body;
    const db = readDB();
    if(db && db.lampu[device] !== undefined) {
        if(timer_on !== undefined) db.lampu[device].timer.on = timer_on;
        if(timer_off !== undefined) db.lampu[device].timer.off = timer_off;
        if(enabled !== undefined) db.lampu[device].timer.enabled = enabled;
        writeDB(db);
        res.json({ success: true });
    } else {
        res.status(400).json({ error: 'Invalid config' });
    }
});

// Settings & Whitelist Admin
app.post('/api/settings', (req, res) => {
    const body = req.body;
    const settings = readSettings();
    if(settings) {
        if(body.whitelist) {
            // Kita pisahkan di settings.json tapi terima dr UI sbg 'whitelist'
            settings.telegram_whitelist = body.whitelist;
        }
        if(body.audio_source) settings.audio_source = body.audio_source;
        if(body.audio_volume !== undefined) {
            settings.audio_volume = body.audio_volume;
            exec(`amixer -D pulse sset Master ${body.audio_volume}%`, (err) => {
                if(err) console.error('Amixer error (Abaikan jika OS bukan linux Desktop):', err.message);
            });
        }
        if(body.telegram_token !== undefined) {
            settings.telegram_token = body.telegram_token;
            console.log('[SERVER] Token Telegram diupdate di database. Restart bot via /api/bot/restart');
        }
        writeSettings(settings);
        res.json({ success: true });
    } else {
        res.status(500).json({ error: 'Settings DB Error' });
    }
});

// Endpoint untuk restart Telegram Bot setelah token diperbarui
app.post('/api/bot/restart', async (req, res) => {
    try {
        const { initTeleBot } = require('./teleApi');
        await initTeleBot();
        res.json({ success: true, message: 'Telegram bot di-restart ulang.' });
    } catch(e) {
        res.status(500).json({ error: e.message });
    }
});

// Endpoint untuk menerima laporan sensor dari ESP8266 (Ampere ACS712)
app.post('/api/sensor', (req, res) => {
    const { device, ampere } = req.body;
    const db = readDB();
    if(db) {
        if(ampere !== undefined) {
            db.sensor.ampere = parseFloat(ampere);
            db.sensor.last_update = Date.now();
        }
        writeDB(db);
        res.json({ success: true });
    } else {
        res.status(500).json({ error: 'DB Error' });
    }
});

// Endpoint API public untuk Web Tamu
app.get('/api/guest/config', (req, res) => {
    const settings = readSettings();
    if(!settings) return res.status(500).json({ error: 'System Error' });
    res.json({
        whatsapp_target: settings.whatsapp_whitelist[0] || ''
    });
});

// Submit Form Tamu
app.post('/api/tamu', (req, res) => {
    const { nama, nowa, pesan } = req.body;
    const db = readDB();
    if(db) {
        const guest = { date: new Date().toISOString(), nama, nowa, pesan };
        if(!db.log_tamu) db.log_tamu = [];
        db.log_tamu.unshift(guest);
        if(db.log_tamu.length > 50) db.log_tamu.pop(); // Max limit
        writeDB(db);

        // Notifikasi ke Admin via Tele/WA melalui app global event
        if(global.sendToAdminTelegram) {
            global.sendToAdminTelegram(`📝 *Pesan Tamu Baru!*\n\nNama: ${nama}\nNo WA: ${nowa}\nPesan: ${pesan}`);
        }
        if(global.sendToAdminWA) {
            global.sendToAdminWA(`📝 *Pesan Tamu Baru!*\n\nNama: ${nama}\nNo WA: ${nowa}\nPesan: ${pesan}`);
        }

        res.json({ success: true });
    } else {
        res.status(500).json({ error: 'DB Error' });
    }
});

// ==========================================
// INTlI GUEST BELL, AUDIO, & ESP32-CAM (PROXY & SCRAPING)
// ==========================================
app.get('/api/bell', async (req, res) => {
    const db = readDB();
    if(!db) return res.status(500).json({ error: 'DB error' });

    console.log('[BELL] Tombol Pintu ditekan!');
    
    // Play Audio Linux Subprocess (Menggunakan path dari settings.json)
    const settings = readSettings();
    const audioSrc = settings ? (settings.audio_source || 'hw:0,0') : 'hw:0,0';
    const trackFile = settings && settings.audio_tamu_path ? settings.audio_tamu_path : 'src/tamu.mp3';
    
    exec(`mpg123 -a ${audioSrc} "${path.join(__dirname, trackFile)}"`, (err) => {
        if(err) console.error('[AUDIO] Gagal Memutar lagu tamu.mp3:', err.message);
    });

    // Capture the Cam
    let photoPath = null;
    try {
        const timestamp = Date.now();
        const savePath = path.join(sampahPath, `${timestamp}.jpg`);
        
        // Scraping Image dari ESP32-CAM IP
        const ipCam = "192.168.1.53";
        const response = await axios({
            url: `http://${ipCam}/capture`,
            method: 'GET',
            responseType: 'arraybuffer',
            timeout: 5000
        });

        fs.writeFileSync(savePath, response.data);
        photoPath = savePath;
        console.log(`[CAM] Foto berhasil diambil dan disimpan ke ${savePath}`);
    } catch(err) {
        console.error('[CAM] Gagal capture ESP32-CAM:', err.message);
    }

    // Send Alert to Admin
    const msg = `🔔 *DINDONG! BELL RUMAH DITEKAN!* 🔔\n\nWaktu: ${new Date().toLocaleString()}`;
    if(global.sendPhotoToAdminTelegram && photoPath) {
        global.sendPhotoToAdminTelegram(msg, photoPath);
    } else if (global.sendToAdminTelegram) {
        global.sendToAdminTelegram(msg + "\n\n(Foto kamera gagal ditangkap)");
    }

    res.json({ success: true, message: 'Bell process run' });
});

// Proxy Live Stream ESP32-CAM ke Dashboard
// Mengurangi beban connection ESP32-CAM jika banyak yang buka web dashboard
let streamRequestActive = false;
app.get('/api/stream', async (req, res) => {
    res.writeHead(200, {
        'Content-Type': 'multipart/x-mixed-replace; boundary=123456789000000000000987654321',
        'Cache-Control': 'no-cache',
        'Connection': 'close',
        'Pragma': 'no-cache'
    });

    try {
        const ipCam = "192.168.1.53";
        const camReq = await axios({
            url: `http://${ipCam}:81/stream`, // Port 81 is common for CameraWebServer stream
            method: 'GET',
            responseType: 'stream'
        });

        camReq.data.pipe(res);
        
        req.on('close', () => {
             camReq.data.destroy(); // stop scraping from ESP32 when dashboard client disconnected
             console.log('[PROXY] Stream Dashboard Closed');
        });
    } catch (err) {
        console.error('[PROXY] Gagal nyambung Stream Kamera', err.message);
        res.end();
    }
});

app.get('/api/camera/resolution', async (req, res) => {
    const { size } = req.query; // framesize
    try {
        const mapRes = { "UXGA": 10, "VGA": 6, "QVGA": 4 }; // ESP32Cam Framesize mapping
        const val = mapRes[size] || 6;
        const ipCam = "192.168.1.53";
        await axios.get(`http://${ipCam}/control?var=framesize&val=${val}`);
        res.json({ success: true });
    } catch(err) {
        res.status(500).json({ error: 'Gagal merubah resolusi' });
    }
});


// Timer Cron logic
setInterval(() => {
    const db = readDB();
    if (!db) return;
    
    let isUpdated = false;
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const currentTime = `${hh}:${mm}`;

    Object.keys(db.lampu).forEach(device => {
        const settings = db.lampu[device].timer;
        if(settings.enabled && settings.on && settings.off) {
            if(currentTime === settings.on && !db.lampu[device].status) {
                db.lampu[device].status = true;
                isUpdated = true;
                console.log(`[TIMER] Menghidupkan Lampu ${device}!`);
            } else if (currentTime === settings.off && db.lampu[device].status) {
                db.lampu[device].status = false;
                isUpdated = true;
                console.log(`[TIMER] Mematikan Lampu ${device}!`);
            }
        }
    });

    for (const [device, data] of Object.entries(db.health)) {
        if (data.status === 'Healthy' && (Date.now() - data.last_ping > 120000)) {
            db.health[device].status = 'DOWN';
            console.log(`[WARNING] Ping timeout! Perangkat ${device} terdeteksi OFFLINE / DOWN.`);
            isUpdated = true;
        }
    }

    if (isUpdated) writeDB(db);
}, 60000);

function initServer() {
    app.listen(PORT, '0.0.0.0', () => {
        console.log(`[SERVER] Express API HTTP berjalan di http://0.0.0.0:${PORT}`);
    });
}

module.exports = { initServer, readDB, writeDB, readSettings, writeSettings, app };
