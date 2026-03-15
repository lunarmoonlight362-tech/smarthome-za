#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClient.h>

const char* ssid = "Nas STB";
const char* password = "AbulBasar132";

IPAddress local_IP(192, 168, 1, 54);
IPAddress gateway(192, 168, 1, 1);
IPAddress subnet(255, 255, 255, 0);

// URL Node.js
const char* server_bell_url = "http://192.168.1.50:3333/api/bell";
const char* server_ping_url = "http://192.168.1.50:3333/api/heartbeat";
const char* device_id = "esp8266_bell";

#define PIN_BUTTON D3 // Tombol push bell 

unsigned long lastPing = 0;
bool buttonState = HIGH;
bool lastButtonState = HIGH;
unsigned long lastDebounceTime = 0;
unsigned long debounceDelay = 50;

void setup() {
  Serial.begin(115200);

  // Pakai Internal Pull-up (Tombol bell dihubungkan ke D3 dan Ground)
  pinMode(PIN_BUTTON, INPUT_PULLUP);

  if (!WiFi.config(local_IP, gateway, subnet)) {
    Serial.println("STA Failed to configure");
  }

  WiFi.begin(ssid, password);
  
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWiFi Terhubung(Bel Rumah).");
}

void loop() {
  if (WiFi.status() == WL_CONNECTED) {
    
    // LOGIKA DEBOUNCING TOMBOL BELL PINTU
    int reading = digitalRead(PIN_BUTTON);
    if (reading != lastButtonState) {
      lastDebounceTime = millis();
    }

    if ((millis() - lastDebounceTime) > debounceDelay) {
      if (reading != buttonState) {
        buttonState = reading;
        
        // LOW = Ditekan (karena INPUT_PULLUP)
        if (buttonState == LOW) {
           Serial.println("TOMBOL DITEKAN! Memanggil API Server STB...");
           tekanBell();
        }
      }
    }
    lastButtonState = reading;

    // Ping Heartbeat
    if (millis() - lastPing > 30000) {
      lastPing = millis();
      kirimHeartbeat();
    }
  }
}

void tekanBell() {
  WiFiClient client;
  HTTPClient http;

  http.begin(client, server_bell_url);
  int httpCode = http.GET();

  if (httpCode > 0) {
    Serial.printf("Bel Berhasil Triggered (HTTP %d)\n", httpCode);
  } else {
    Serial.printf("Gagal menembak /api/bell\n");
  }
  http.end();
}

void kirimHeartbeat() {
  WiFiClient client;
  HTTPClient http;

  http.begin(client, server_ping_url);
  http.addHeader("Content-Type", "application/json");

  String postData = "{\"device\":\"" + String(device_id) + "\"}";

  int httpCode = http.POST(postData);
  if (httpCode > 0) {
    Serial.println("Ping heartbeat bel terkirim.");
  }
  http.end();
}
