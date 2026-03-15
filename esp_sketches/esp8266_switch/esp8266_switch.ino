#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClient.h>
#include <ArduinoJson.h>

// Konfigurasi WiFi dan IP Statis
const char* ssid = "Nas STB";
const char* password = "AbulBasar132";

IPAddress local_IP(192, 168, 1, 52);
IPAddress gateway(192, 168, 1, 1);
IPAddress subnet(255, 255, 255, 0);

// URL Server Node.js Armbian (STB)
const char* server_status_url = "http://192.168.1.50:3333/api/status";
const char* server_ping_url = "http://192.168.1.50:3333/api/heartbeat";
const char* device_id = "esp8266_switch";

// Pin Definition
#define RELAY_UTAMA D1
#define RELAY_BELAJAR D2

// Pin LED Strip MOSFET (PWM)
#define MOSFET_R D5
#define MOSFET_G D6
#define MOSFET_B D7

// ACS712 Sensor Arus
#define ACS_PIN A0

unsigned long lastStatusUpdate = 0;
unsigned long lastPing = 0;

void setup() {
  Serial.begin(115200);

  // Setup Pin Mode
  pinMode(RELAY_UTAMA, OUTPUT);
  pinMode(RELAY_BELAJAR, OUTPUT);
  pinMode(MOSFET_R, OUTPUT);
  pinMode(MOSFET_G, OUTPUT);
  pinMode(MOSFET_B, OUTPUT);

  // Matikan semua fungsi saat boot
  digitalWrite(RELAY_UTAMA, HIGH);  // Asumsi Active LOW, disetel mati dulu
  digitalWrite(RELAY_BELAJAR, HIGH);
  analogWrite(MOSFET_R, 0);
  analogWrite(MOSFET_G, 0);
  analogWrite(MOSFET_B, 0);

  // Koneksi ke WiFi
  if (!WiFi.config(local_IP, gateway, subnet)) {
    Serial.println("STA Failed to configure");
  }

  WiFi.begin(ssid, password);
  Serial.print("Menghubungkan ke ");
  Serial.println(ssid);

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.println("\nWiFi Terhubung.");
  Serial.print("IP address: ");
  Serial.println(WiFi.localIP());
}

void loop() {
  if (WiFi.status() == WL_CONNECTED) {
    
    // 1. POLLING STATUS SETIAP 5 DETIK
    if (millis() - lastStatusUpdate > 5000) {
      lastStatusUpdate = millis();
      ambilStatusDariServer();
    }

    // 2. KIRIM HEARTBEAT PING SETIAP 30 DETIK (Bisa sekalian kirim AMPERE)
    // Note: Di Node.js baru nerima device id saja, tapi ini dikembangkan sedikit ping bisa kirim arus ACS712
    if (millis() - lastPing > 30000) {
      lastPing = millis();
      kirimHeartbeat();
    }

  } else {
    // Jika koneksi terputus, matikan relay demi keamanan (Opsional)
    digitalWrite(RELAY_UTAMA, HIGH);
    digitalWrite(RELAY_BELAJAR, HIGH);
    analogWrite(MOSFET_R, 0);
    analogWrite(MOSFET_G, 0);
    analogWrite(MOSFET_B, 0);
  }
}

void ambilStatusDariServer() {
  WiFiClient client;
  HTTPClient http;

  http.begin(client, server_status_url);
  int httpCode = http.GET();

  if (httpCode > 0) {
    if (httpCode == HTTP_CODE_OK) {
      String payload = http.getString();
      
      // Parse JSON (Memory alloc: 512 bytes is enough)
      StaticJsonDocument<512> doc;
      DeserializationError error = deserializeJson(doc, payload);

      if (!error) {
        bool lampuUtama = doc["lampu_utama"];
        bool lampuBelajar = doc["lampu_belajar"];
        bool ledStatus = doc["led_strip"]["status"];
        int ledR = doc["led_strip"]["r"];
        int ledG = doc["led_strip"]["g"];
        int ledB = doc["led_strip"]["b"];

        // Eksekusi Relay (Jika Active LOW pakai `!lampuUtama`)
        digitalWrite(RELAY_UTAMA, lampuUtama ? LOW : HIGH);
        digitalWrite(RELAY_BELAJAR, lampuBelajar ? LOW : HIGH);

        // Eksekusi PWM MOSFET
        if (ledStatus) {
          // ESP8266 default pin PWM Max itu 1023, jadi nilai 0-255 dikalikan 4 atau pakai map()
          analogWrite(MOSFET_R, map(ledR, 0, 255, 0, 1023));
          analogWrite(MOSFET_G, map(ledG, 0, 255, 0, 1023));
          analogWrite(MOSFET_B, map(ledB, 0, 255, 0, 1023));
        } else {
          analogWrite(MOSFET_R, 0);
          analogWrite(MOSFET_G, 0);
          analogWrite(MOSFET_B, 0);
        }

        Serial.println("Berhasil mengupdate status aktuator!");
      } else {
        Serial.print("Gagal parsing JSON: ");
        Serial.println(error.c_str());
      }
    }
  } else {
    Serial.printf("[HTTP] GET gagal, error: %s\n", http.errorToString(httpCode).c_str());
  }
  http.end();
}

float bacaArusACS() {
  // Simulasi sederhana baca ACS712
  // Butuh kalibrasi offset (standar Vcc/2 = ~512)
  int adc = analogRead(ACS_PIN);
  float voltage = (adc / 1024.0) * 3.3; // Tegangan pin ADC esp mentok 1.0v 
  // Untuk di ESP8266 biasa pakai resistor divider agar bisa baca 5v.
  
  // Karena ini kompleks, kita simulasi saja atau baca raw.
  // Sesuaikan rumusnya dengan modul ACS-mu (cth: 5A, 20A, 30A)
  float arus = (voltage - 2.5) / 0.185; 
  return arus < 0 ? 0 : arus; // Cegah nilai negatif fluktuasi
}

void kirimHeartbeat() {
  WiFiClient client;
  HTTPClient http;

  // Kirim heartbeat Device ID
  http.begin(client, server_ping_url);
  http.addHeader("Content-Type", "application/json");
  String postData = "{\"device\":\"" + String(device_id) + "\"}";
  int httpCode = http.POST(postData);
  if (httpCode > 0) {
    Serial.printf("[PING] Heartbeat OK, Code: %d\n", httpCode);
  } else {
    Serial.println("[PING] Gagal kirim heartbeat!");
  }
  http.end();

  // Kirim data sensor Ampere ke /api/sensor (Node.js menyimpan ke database)
  float arus = bacaArusACS();
  Serial.printf("[SENSOR] Arus ACS712: %.2f A\n", arus);

  HTTPClient httpSensor;
  httpSensor.begin(client, "http://192.168.1.50:3333/api/sensor");
  httpSensor.addHeader("Content-Type", "application/json");
  String sensorData = "{\"device\":\"esp8266_switch\",\"ampere\":" + String(arus, 2) + "}";
  httpSensor.POST(sensorData);
  httpSensor.end();
}
