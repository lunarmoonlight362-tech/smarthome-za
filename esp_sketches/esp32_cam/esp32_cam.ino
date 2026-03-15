/*
   Perhatian: Ini adalah wrapper untuk ESP32-CAM (Camera Web Server standard).
   Kebanyakan sintaks library bawaannya disembunyikan dalam file cpp seperti 'app_httpd.cpp', 
   tapi pada skema stateless kita, ESP32-CAM ini pada dasarnya hanya menyalakan 
   kamera dan nyambung WiFi saja.

   Di main .ino kita cukup tambahkan koneksi Static IP & tugas Ping Heartbeat saja.
*/
#include "esp_camera.h"
#include <WiFi.h>
#include <HTTPClient.h>

// ========== KONFIGURASI KAMERA (AI THINKER) ============
#define CAMERA_MODEL_AI_THINKER
#include "camera_pins.h"

const char* ssid = "Nas STB";
const char* password = "AbulBasar132";

IPAddress local_IP(192, 168, 1, 53);
IPAddress gateway(192, 168, 1, 1);
IPAddress subnet(255, 255, 255, 0);

// Proxy Node.js Url untuk Health Check
const char* server_ping_url = "http://192.168.1.50:3333/api/heartbeat";
const char* device_id = "esp32_cam";

unsigned long lastPing = 0;

void startCameraServer();

void setup() {
  Serial.begin(115200);
  Serial.setDebugOutput(true);
  Serial.println();

  camera_config_t config;
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer = LEDC_TIMER_0;
  config.pin_d0 = Y2_GPIO_NUM;
  config.pin_d1 = Y3_GPIO_NUM;
  config.pin_d2 = Y4_GPIO_NUM;
  config.pin_d3 = Y5_GPIO_NUM;
  config.pin_d4 = Y6_GPIO_NUM;
  config.pin_d5 = Y7_GPIO_NUM;
  config.pin_d6 = Y8_GPIO_NUM;
  config.pin_d7 = Y9_GPIO_NUM;
  config.pin_xclk = XCLK_GPIO_NUM;
  config.pin_pclk = PCLK_GPIO_NUM;
  config.pin_vsync = VSYNC_GPIO_NUM;
  config.pin_href = HREF_GPIO_NUM;
  config.pin_sscb_sda = SIOD_GPIO_NUM;
  config.pin_sscb_scl = SIOC_GPIO_NUM;
  config.pin_pwdn = PWDN_GPIO_NUM;
  config.pin_reset = RESET_GPIO_NUM;
  config.xclk_freq_hz = 20000000;
  config.pixel_format = PIXFORMAT_JPEG;

  if(psramFound()){
    config.frame_size = FRAMESIZE_UXGA; // Kamera kualitas maksimal
    config.jpeg_quality = 10;
    config.fb_count = 2;
  } else {
    config.frame_size = FRAMESIZE_SVGA;
    config.jpeg_quality = 12;
    config.fb_count = 1;
  }

  // Init Camera
  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    Serial.printf("Camera init failed with error 0x%x", err);
    return;
  }

  // Connect to Wi-Fi
  if (!WiFi.config(local_IP, gateway, subnet)) {
    Serial.println("STA Failed to configure");
  }

  WiFi.begin(ssid, password);

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("");
  Serial.println("WiFi connected");
  Serial.print("Camera Stream Ready! Use 'http://");
  Serial.print(WiFi.localIP());
  Serial.println(":81/stream' to view");

  // Fungsi internal bawaan ESP32 Arduino ide untuk CameraWebServer.
  startCameraServer();
}

void loop() {
  if (WiFi.status() == WL_CONNECTED) {
    
    // Heartbeat PING node.js
    if (millis() - lastPing > 30000) {
      lastPing = millis();

      HTTPClient http;
      // Gunakan String dan payload sederhana HTTP POST
      http.begin(server_ping_url);
      http.addHeader("Content-Type", "application/json");

      String postData = "{\"device\":\"" + String(device_id) + "\"}";

      int httpCode = http.POST(postData);
      if (httpCode > 0) {
        Serial.printf("[PING] Berhasil mengirim detak jantung. response: %d\n", httpCode);
      } else {
        Serial.printf("[PING] HTTP POST Gagal: %d\n", httpCode);
      }
      http.end();
    }

  }
}
