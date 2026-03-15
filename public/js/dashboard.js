// Konfigurasi Polling State
let currentState = {};

// Polling status secara periodik dari server Node setiap 3 detik
async function fetchStatus() {
    try {
        const res = await fetch('/api/admin/status');
        if (!res.ok) return;
        const data = await res.json();
        
        // Render state ke DOM
        renderState(data);

    } catch (err) {
        console.error('Koneksi terputus dari Backend local.', err);
    }
}

setInterval(fetchStatus, 3000);
fetchStatus();

// Renderer DOM
function renderState(db) {
    // Render Health Check
    Object.keys(db.health).forEach(dev => {
        const el = document.getElementById('health-' + dev);
        if (el) {
            const status = db.health[dev].status;
            el.innerText = status;
            el.className = status === 'Healthy' 
                ? 'bg-green-500/20 text-green-400 px-2 py-1 border border-green-500/30 rounded text-xs' 
                : 'bg-red-500/20 text-red-500 px-2 py-1 border border-red-500/30 rounded text-xs animate-pulse';
        }
    });

    // Render Lampu Buttons
    updateLampuBtn('btn-lampu-utama', db.lampu.utama.status);
    updateLampuBtn('btn-lampu-belajar', db.lampu.belajar.status);
    
    // Timer values (Only init if not focused so we don't overwrite user typings)
    if(document.activeElement.id !== 'timer-utama-on') document.getElementById('timer-utama-on').value = db.lampu.utama.timer.on;
    if(document.activeElement.id !== 'timer-utama-off') document.getElementById('timer-utama-off').value = db.lampu.utama.timer.off;
    if(document.activeElement.id !== 'timer-belajar-on') document.getElementById('timer-belajar-on').value = db.lampu.belajar.timer.on;
    if(document.activeElement.id !== 'timer-belajar-off') document.getElementById('timer-belajar-off').value = db.lampu.belajar.timer.off;

    // LED Strip Button
    updateLampuBtn('btn-led', db.led_strip.status);

    // Ampere
    document.getElementById('ampere-meter').innerText = db.sensor.ampere.toFixed(2) + ' A';

    // WA & settings
    document.getElementById('wa-status').innerText = db.wa_status || 'Disconnected';
    if(document.activeElement.id !== 'tele-id') {
        const adminId = db.settings.whitelist[0];
        if (adminId) document.getElementById('tele-id').value = adminId;
    }

    currentState = db; // cache
}

function updateLampuBtn(id, isSetOn) {
    const el = document.getElementById(id);
    if (!el) return;
    if (isSetOn) {
        el.innerText = 'ON';
        el.className = 'bg-green-500/20 text-green-400 border border-green-400 px-4 py-2 rounded-full w-20 shadow-[0_0_15px_rgba(7ade80,0.3)] transition';
    } else {
        el.innerText = 'OFF';
        el.className = 'bg-red-500/20 text-red-500 border border-red-500 px-4 py-2 rounded-full w-20 shadow-[0_0_10px_rgba(239,68,68,0.2)] transition';
    }
}

// ===================
// KONTROL API WRAPPER
// ===================

async function toggleLampu(device) {
    if (!currentState || !currentState.lampu) return;
    const current = currentState.lampu[device].status;
    const body = { device, status: !current };
    
    // Fast update UI (optimistic)
    updateLampuBtn(`btn-lampu-${device}`, !current);

    await fetch('/api/lampu', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(body)
    });
    fetchStatus(); // re-sync
}

async function toggleLED() {
    if (!currentState || !currentState.led_strip) return;
    const current = currentState.led_strip.status;
    
    // Fast update UI (optimistic)
    updateLampuBtn('btn-led', !current);

    await fetch('/api/rgb', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ status: !current })
    });
    fetchStatus(); // re-sync
}

// Konversi Hex to RGB
function hexToRgb(hex) {
    var result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
    } : null;
}

async function changeColor() {
    const hex = document.getElementById('rgb-picker').value;
    const rgb = hexToRgb(hex);
    if(!rgb) return;
    
    await fetch('/api/rgb', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ r: rgb.r, g: rgb.g, b: rgb.b })
    });
}

function changeBrightness() {
    // Slider ini fiktif untuk demo, bisa diarahkan mengubah opacity R G B.
}

async function saveTimer(device) {
    const onVal = document.getElementById(`timer-${device}-on`).value;
    const offVal = document.getElementById(`timer-${device}-off`).value;

    await fetch('/api/timer', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ device, timer_on: onVal, timer_off: offVal, enabled: true })
    });
    alert(`Timer ${device} disimpan! ON: ${onVal}, OFF: ${offVal}`);
}

async function saveTeleId() {
    const chat_id = document.getElementById('tele-id').value;
    await fetch('/api/settings', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ whitelist: [chat_id] }) // override
    });
    alert('ID Telegram berhasil dimasukkan ke Whitelist Administor!');
}

async function setVolume() {
    const vol = document.getElementById('audio-vol').value;
    document.getElementById('vol-val').innerText = `${vol}%`;
    const device = document.getElementById('audio-out').value;

    await fetch('/api/settings', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ audio_source: device, audio_volume: parseInt(vol) })
    });
}

async function testBell() {
    alert("Trigger API Bell ke /api/bell");
    fetch('/api/bell').catch(e => console.error(e));
}

// Minta resolusi ESP-CAM yang baru
async function setRes(framesize) {
    // Karena ESP32CAM pakai framesize index untuk setel stream, misal VGA=6, HD(UXGA)=10
    // Biar STB yang urus mappingnya di endpoint proxy
    await fetch(`/api/camera/resolution?size=${framesize}`);
}

// Bot WA Function
async function reqQr() {
    showElement('wa-display-area');
    hideElement('wa-qr-img');
    hideElement('wa-code-text');
    document.getElementById('wa-code-text').innerText = "...";
    
    // API request fetch QR base64/link dari backend
}
async function reqPair() {
    showElement('wa-display-area');
    hideElement('wa-qr-img');
    showElement('wa-code-text');
    document.getElementById('wa-code-text').innerHTML = "MAMPU<br>TIDAK<br>SULIT"; // Simulasi text Code
}
