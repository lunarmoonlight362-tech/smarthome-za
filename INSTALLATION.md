# Panduan Instalasi Smart Home STB & ESP

Dokumen ini berisi langkah-langkah lengkap untuk menyiapkan Server Node.js di Armbian/OpenWRT STB dan melakukan flashing sketch kode ke perangkat ESP8266 serta ESP32-CAM.

---

## 1. Persiapan Server STB (Node.js)

Sebagai "Otak" utama dari sistem Smart Home yang beroperasi secara Stateless, STB harus memiliki Node.js.

### Kebutuhan Sistem:
- OS: Armbian / OpenWRT / Ubuntu Server
- Node.js versi 18 atau ke atas
- Koneksi Internet (untuk NPM install)
- Akses terminal/SSH ke STB

### Langkah Instalasi Backend:
1. Pindahkan seluruh folder `smarthome` ke dalam STB Anda (misalnya di `/home/root/smarthome`).
2. Buka terminal/SSH STB, arahkan ke folder tersebut:
   ```bash
   cd /home/root/smarthome
   ```
3. Install semua dependencies Node.js yang sudah dideklarasikan di `package.json`:
   ```bash
   npm install
   ```
4. Edit file `teleApi.js`, pada baris 5, ubah token `GABUNGKAN_SAJA_DENGAN_ENV...` dengan Token Bot Telegram asli Anda dari **@BotFather**.
5. Jalankan server:
   ```bash
   npm start
   ```
6. Pada saat pertama kali jalan, backend akan menampilkan QR Code WhatsApp di terminal. Buka HP admin, lalu ke menu **Linked Devices (Perangkat Tertaut)** -> **Scan QR** untuk menghubungkan nomor WA bot.

*Aplikasi kini berjalan di port `3333` dan Node.js siap menerima heartbeat dari semua sensor ESP.*

---

## 2. Persiapan Arduino IDE & Library (ESP)

Untuk meng-upload kode ke microcontroller, gunakan Arduino IDE di PC/Laptop Anda.

### A. Pengaturan Board Manager
Pastikan Anda sudah menginstal plugin board untuk ESP8266 dan ESP32 di menu **File > Preferences > Additional Boards Manager URLs**:
- `http://arduino.esp8266.com/stable/package_esp8266com_index.json`
- `https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json`

Setelah itu, buka **Tools > Board > Boards Manager** dan install:
- **esp8266** by ESP8266 Community
- **esp32** by Espressif Systems

### B. Library yang Perlu Diinstall
Buka menu **Sketch > Include Library > Manage Libraries**, lalu cari dan install:
1. **ArduinoJson** (Oleh Benoit Blanchon) - *Hanya dibutuhkan untuk `esp8266_switch.ino` (Parsing perintah Lampu dll dari STB).*

*Catatan: Library `WiFi.h`, `ESP8266WiFi.h`, `HTTPClient`, dan `esp_camera.h` sudah ter-install otomatis (bawaan) ketika Anda memasang Board ESP di atas.*

---

## 3. Klarifikasi Kode ESP32-CAM (Sangat Penting!)

Pertanyaan Anda: *"Apakah code esp32cam udah yakin benar?"*

**Jawaban:** Kode utama `.ino`-nya sudah benar secara logika (inject IP Statis & ping interval). **TETAPI**, ESP32-CAM tidak bisa berdiri hanya dengan 1 file `.ino` saja. Di dalam file `esp32_cam.ino` yang saya buat sebelumnya, terdapat pemanggilan fungsi `startCameraServer();`. Fungsi ini berisi ratusan bahkan ribuan baris kode C++ internal untuk HTTP Server kamera, yang file-filenya sengaja dipisahkan oleh Espressif.

**Cara Upload `esp32_cam` yang Benar:**
1. Buka Arduino IDE.
2. Klik menu **File > Examples > ESP32 > Camera > CameraWebServer**.
3. Arduino akan membuka project baru dengan 4 file yang otomatis terbuka dalam bentuk Tabs (Tab atas):
   - `CameraWebServer.ino`
   - `app_httpd.cpp`
   - `camera_index.h`
   - `camera_pins.h`
4. Hapus SELURUH teks kode yang ada di tab pertama (`CameraWebServer.ino`), lalu **GANTIKAN / PASTE** dengan kode dari file `esp32_cam.ino` yang telah saya buatkan sebelumnya!
5. **Jangan ubah kode pada tab `app_httpd.cpp` dan lainnya.**
6. Di menu **Tools**, pastikan pengaturan board seperti ini:
   - Board: "AI Thinker ESP32-CAM"
   - CPU Frequency: "240MHz"
   - Flash Mode: "QIO"
   - Partition Scheme: "Huge APP (3MB No OTA/1MB SPIFFS)" (Wajib agar tidak memori penuh).
7. Klik Upload (Gunakan modul FTDI/TTL CH340. Untuk upload, sambungkan pin `IO0` ke `GND` sebelum menekan tombol RST, lalu lepas saat compiling code/Connecting...).

---

## 4. Konfigurasi Modul & Perangkat Lainnya

### A. ESP8266 (Smart Switch & Sensor)
- Board di Arduino IDE: "NodeMCU 1.0 (ESP-12E Module)" atau "Generic ESP8266 Module".
- Buka file `esp8266_switch.ino`.
- Pastikan sensor ACS712 terhubung ke pin `A0` (Gunakan resistor voltage divider jika diperlukan karena pin ADC ESP8266 max 1.0V/3.3V).
- Relay Lampu (Active LOW/HIGH) terhubung ke `D1` dan `D2`.
- PWM RGB MOSFET R, G, B terhubung berturut-turut ke `D5`, `D6`, `D7`.
- Upload langsung kode tersebut.

### B. ESP8266 (Smart Bell)
- Board di Arduino IDE: "NodeMCU 1.0" atau Wemos D1 Mini.
- Buka file `esp8266_bell.ino`.
- Hubungkan tombol Push Button di antara pin `D3` dan `GND`. Kode ini menggunakan `INPUT_PULLUP` di sisi software sehingga tidak memerlukan resistor tambahan.
- Upload kode.

---

### Selesai!
Nyalakan semua sistem:
1. Nyalakan STB Armbian, jalankan bot `npm start`.
2. Nyalakan semua board ESP menggunakan adaptor 5V yang memadai.
3. Buka HP/Laptop yang satu jaringan (IP `192.168.1.50:3333/dashboard.html`) untuk melihat bahwa semua status "Healthy" yang berarti ping heartbeat berjalan sukses!
