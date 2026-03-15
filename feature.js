const { readDB, writeDB } = require('./server');

/**
 * Handle input dari bot WA dan Telegram
 * @param {string} text Text chat yang masuk berawalan "/" 
 * @param {string} platform 'whatsapp' | 'telegram'
 * @param {string} senderId ID atau Nomor pengirim
 * @returns {string} String balasan (reply)
 */
async function handleFeatures(text, platform, senderId) {
    console.log(`[BOT] Command dari ${platform} (${senderId}): ${text}`);
    const args = text.trim().split(' ');
    const command = args[0].toLowerCase();

    const db = readDB();
    if (!db) return "Error internal membaca database STB.";

    switch (command) {
        case '/status':
            return `*Laporan Status IoT (${new Date().toLocaleTimeString()}):*
            
💡 Lampu Utama: ${db.lampu.utama.status ? 'ON' : 'OFF'}
💡 Lampu Belajar: ${db.lampu.belajar.status ? 'ON' : 'OFF'}
🎨 LED Strip: R:${db.led_strip.r} G:${db.led_strip.g} B:${db.led_strip.b} - ${db.led_strip.status ? 'ON' : 'OFF'}

⚡ Daya Listrik (Ampere): ${db.sensor.ampere} A

🩺 *Health Check ESP:*
- Saklar Utama (192.168.1.52): ${db.health.esp8266_switch.status}
- ESP32-CAM (192.168.1.53): ${db.health.esp32_cam.status}
- Smart Bell (192.168.1.54): ${db.health.esp8266_bell.status}
`;

        case '/lampu1':
            // '/lampu1 on' atau '/lampu1 off'
            if (!args[1]) return "Gunakan format: /lampu1 on ATAU /lampu1 off";
            const val = args[1].toLowerCase() === 'on';
            db.lampu.utama.status = val;
            writeDB(db);
            return `Lampu Utama (Relay 1) berhasil diubah menjadi ${val ? 'ON' : 'OFF'}.`;

        case '/lampu2':
            if (!args[1]) return "Gunakan format: /lampu2 on ATAU /lampu2 off";
            const val2 = args[1].toLowerCase() === 'on';
            db.lampu.belajar.status = val2;
            writeDB(db);
            return `Lampu Belajar (Relay 2) berhasil diubah menjadi ${val2 ? 'ON' : 'OFF'}.`;

        case '/rgb':
            // Format: /rgb 255,0,0
            if (!args[1]) return "Gunakan format: /rgb 255,0,0\nAtau: /rgb on / /rgb off";
            
            if (args[1] === 'on' || args[1] === 'off') {
                db.led_strip.status = args[1] === 'on';
                writeDB(db);
                return `LED Strip RGB diubah menjadi ${args[1].toUpperCase()}.`;
            }

            const colors = args[1].split(',');
            if (colors.length === 3) {
                db.led_strip.r = parseInt(colors[0]);
                db.led_strip.g = parseInt(colors[1]);
                db.led_strip.b = parseInt(colors[2]);
                writeDB(db);
                return `Warna LED Strip diperbarui ke Mode R:${db.led_strip.r} G:${db.led_strip.g} B:${db.led_strip.b}`;
            }
            return "Format RGB Salah.";

        case '/timer':
            // Format: /timer lampu1 18:00 on  | Atau: /timer lampu1 06:00 off
            if (args.length < 4) return "Format: /timer lampu1 {HH:MM} {on|off}\nContoh: /timer lampu1 18:00 on";
            
            const trgLamp = args[1] === 'lampu1' ? 'utama' : (args[1] === 'lampu2' ? 'belajar' : null);
            if (!trgLamp) return "Parameter lampu salah, gunakan lampu1 atau lampu2";

            const timeString = args[2];
            const onOff = args[3].toLowerCase();

            if (onOff === 'on') {
                db.lampu[trgLamp].timer.on = timeString;
                db.lampu[trgLamp].timer.enabled = true;
            } else if (onOff === 'off') {
                db.lampu[trgLamp].timer.off = timeString;
                db.lampu[trgLamp].timer.enabled = true;
            } else {
                return "Perintah invalid (gunakan on/off)";
            }
            
            writeDB(db);
            return `Jadwal Timer untuk ${args[1]} diset: Jam ${onOff.toUpperCase()} pada ${timeString}.`;

        case '/tamu':
            if (!db.log_tamu || db.log_tamu.length === 0) return "Belum ada history tamu mengisi buku.";
            let textRep = `*📝 5 Daftar Tamu Terakhir:*\n\n`;
            
            db.log_tamu.slice(0, 5).forEach((tamu, idx) => {
                const dt = new Date(tamu.date).toLocaleString('id-ID');
                textRep += `${idx+1}. *${tamu.nama}*\nWA: ${tamu.nowa}\nPesan: ${tamu.pesan}\nWaktu: ${dt}\n\n`;
            });
            return textRep;

        default:
            return "Perintah tidak ditemukan.\n\nDaftar Command:\n/status\n/lampu1 [on/off]\n/lampu2 [on/off]\n/rgb 255,255,255\n/timer lampu1 18:00 on\n/tamu";
    }
}

module.exports = handleFeatures;
