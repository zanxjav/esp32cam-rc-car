/*
 * ==============================================================================
 * ESP32-CAM RC ROBOT CAR - FIRMWARE WITH FIREBASE REALTIME DB & CAMERA SERVER
 * ==============================================================================
 * 
 * Hardware: AI Thinker ESP32-CAM + L298N / L9110S Motor Driver
 * 
 * Fitur:
 * 1. MJPEG Camera Live Stream Server (Port 81 atau 80)
 * 2. Kontrol Real-time Firebase Realtime Database (Arah, Kecepatan, Flash & Lampu Tambahan)
 * 3. Failsafe Motor Stop
 * 4. Dukungan OTA (Over The Air) Flashing
 * ==============================================================================
 */

#define ENABLE_USER_AUTH
#define ENABLE_DATABASE

#include "esp_camera.h"
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <FirebaseClient.h>
#include <ArduinoOTA.h>
#include "esp_http_server.h"

// ============================================================
// 1. WIFI CONFIGURATION
// ============================================================

const char* ssid     = "GALAXY A33 5G";
const char* password = "cicing77";

// ============================================================
// 2. FIREBASE CONFIGURATION
// ============================================================

#define API_KEY       "AIzaSyAxPO-OEL2cnlQstspnjkyIq-3VOzYK8KM"
#define USER_EMAIL    "esp32@greenhouse.local"
#define USER_PASSWORD "itera123"

// ISI DATABASE URL ANDA DI SINI (Contoh: "https://nama-project-rtdb.asia-southeast1.firebasedatabase.app")
#define DATABASE_URL  ""

// ============================================================
// 3. FIREBASE OBJECT
// ============================================================

WiFiClientSecure ssl_client;
using AsyncClient = AsyncClientClass;

AsyncClient aClient(ssl_client);

UserAuth user_auth(
  API_KEY,
  USER_EMAIL,
  USER_PASSWORD
);

FirebaseApp firebaseApp;
RealtimeDatabase Database;

bool firebaseStarted  = false;
bool firebaseWasReady = false;

// ============================================================
// 4. CAMERA - AI THINKER PINOUT
// ============================================================

#define PWDN_GPIO_NUM     32
#define RESET_GPIO_NUM    -1
#define XCLK_GPIO_NUM      0
#define SIOD_GPIO_NUM     26
#define SIOC_GPIO_NUM     27

#define Y9_GPIO_NUM       35
#define Y8_GPIO_NUM       34
#define Y7_GPIO_NUM       39
#define Y6_GPIO_NUM       36
#define Y5_GPIO_NUM       21
#define Y4_GPIO_NUM       19
#define Y3_GPIO_NUM       18
#define Y2_GPIO_NUM        5

#define VSYNC_GPIO_NUM    25
#define HREF_GPIO_NUM     23
#define PCLK_GPIO_NUM     22

// HTTP Server Handle untuk Live Streaming Kamera
httpd_handle_t stream_httpd = NULL;

// ============================================================
// 5. MOTOR PINOUT & PWM
// ============================================================

#define M1A 14
#define M1B 15

#define M2A 13
#define M2B 12

// PWM Channels untuk Motor
#define PWM_FREQ 1000
#define PWM_RES  8
#define CH_M1A   2
#define CH_M1B   3
#define CH_M2A   4
#define CH_M2B   5

// ============================================================
// 6. LIGHT PINOUT
// ============================================================

#define FLASH_PIN     4   // Onboard Flash High-Power LED
#define AUX_LIGHT_PIN 2   // Lampu Tambahan (Headlight / Aux LED)

// ============================================================
// 7. ROBOT STATE
// ============================================================

int speedValue = 180;
String directionValue = "stop";
bool flashState = false;
bool auxLightState = false;

// ============================================================
// 8. TIMERS & INTERVALS
// ============================================================

unsigned long lastControl = 0;
unsigned long lastStatus  = 0;

const unsigned long CONTROL_INTERVAL = 150; // Lebih responsif (150ms)
const unsigned long STATUS_INTERVAL  = 2500;

// ============================================================
// 9. WIFI STATE
// ============================================================

enum WifiState {
  WIFI_IDLE,
  WIFI_CONNECTING,
  WIFI_CONNECTED
};

WifiState wifiState = WIFI_IDLE;

unsigned long wifiStart = 0;
unsigned long wifiRetry = 0;
unsigned long dotTimer  = 0;

// ============================================================
// 10. MOTOR CONTROL FUNCTIONS (DENGAN PWM SPEED CONTROL)
// ============================================================

void initMotors() {
  ledcSetup(CH_M1A, PWM_FREQ, PWM_RES);
  ledcSetup(CH_M1B, PWM_FREQ, PWM_RES);
  ledcSetup(CH_M2A, PWM_FREQ, PWM_RES);
  ledcSetup(CH_M2B, PWM_FREQ, PWM_RES);

  ledcAttachPin(M1A, CH_M1A);
  ledcAttachPin(M1B, CH_M1B);
  ledcAttachPin(M2A, CH_M2A);
  ledcAttachPin(M2B, CH_M2B);

  stopMotor();
}

void stopMotor() {
  ledcWrite(CH_M1A, 0);
  ledcWrite(CH_M1B, 0);
  ledcWrite(CH_M2A, 0);
  ledcWrite(CH_M2B, 0);
}

void forward() {
  ledcWrite(CH_M1A, speedValue);
  ledcWrite(CH_M1B, 0);
  ledcWrite(CH_M2A, speedValue);
  ledcWrite(CH_M2B, 0);
}

void backward() {
  ledcWrite(CH_M1A, 0);
  ledcWrite(CH_M1B, speedValue);
  ledcWrite(CH_M2A, 0);
  ledcWrite(CH_M2B, speedValue);
}

void left() {
  ledcWrite(CH_M1A, 0);
  ledcWrite(CH_M1B, speedValue);
  ledcWrite(CH_M2A, speedValue);
  ledcWrite(CH_M2B, 0);
}

void right() {
  ledcWrite(CH_M1A, speedValue);
  ledcWrite(CH_M1B, 0);
  ledcWrite(CH_M2A, 0);
  ledcWrite(CH_M2B, speedValue);
}

void applyMotor() {
  if (directionValue == "forward")
    forward();
  else if (directionValue == "backward")
    backward();
  else if (directionValue == "left")
    left();
  else if (directionValue == "right")
    right();
  else
    stopMotor();
}

// ============================================================
// 11. CAMERA STREAM SERVER (MJPEG HTTP STREAMER)
// ============================================================

#define PART_BOUNDARY "123456789000000000000987654321"
static const char* _STREAM_CONTENT_TYPE = "multipart/x-mixed-replace;boundary=" PART_BOUNDARY;
static const char* _STREAM_BOUNDARY = "\r\n--" PART_BOUNDARY "\r\n";
static const char* _STREAM_PART = "Content-Type: image/jpeg\r\nContent-Length: %u\r\n\r\n";

static esp_err_t stream_handler(httpd_req_t *req) {
  camera_fb_t * fb = NULL;
  esp_err_t res = ESP_OK;
  size_t _jpg_buf_len = 0;
  uint8_t * _jpg_buf = NULL;
  char * part_buf[64];

  res = httpd_resp_set_type(req, _STREAM_CONTENT_TYPE);
  if(res != ESP_OK) return res;

  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");

  while(true) {
    fb = esp_camera_fb_get();
    if (!fb) {
      Serial.println("[CAMERA] Frame buffer get failed");
      res = ESP_FAIL;
    } else {
      _jpg_buf_len = fb->len;
      _jpg_buf = fb->buf;
    }
    if(res == ESP_OK){
      size_t hlen = snprintf((char *)part_buf, 64, _STREAM_PART, _jpg_buf_len);
      res = httpd_resp_send_chunk(req, (const char *)part_buf, hlen);
    }
    if(res == ESP_OK){
      res = httpd_resp_send_chunk(req, (const char *)_jpg_buf, _jpg_buf_len);
    }
    if(res == ESP_OK){
      res = httpd_resp_send_chunk(req, _STREAM_BOUNDARY, strlen(_STREAM_BOUNDARY));
    }
    if(fb){
      esp_camera_fb_return(fb);
      fb = NULL;
      _jpg_buf = NULL;
    } else if(res != ESP_OK){
      break;
    }
  }
  return res;
}

void startCameraServer() {
  httpd_config_t config = HTTPD_DEFAULT_CONFIG();
  config.server_port = 81;
  config.ctrl_port = 32769;

  httpd_uri_t stream_uri = {
    .uri       = "/stream",
    .method    = HTTP_GET,
    .handler   = stream_handler,
    .user_ctx  = NULL
  };

  Serial.printf("[CAMERA SERVER] Starting stream on port: '%d'\n", config.server_port);
  if (httpd_start(&stream_httpd, &config) == ESP_OK) {
    httpd_register_uri_handler(stream_httpd, &stream_uri);
    Serial.println("[CAMERA SERVER] Ready! Endpoint: /stream");
  }
}

// ============================================================
// 12. CAMERA INITIALIZATION
// ============================================================

void initCamera() {
  camera_config_t config;
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer   = LEDC_TIMER_0;
  config.pin_d0       = Y2_GPIO_NUM;
  config.pin_d1       = Y3_GPIO_NUM;
  config.pin_d2       = Y4_GPIO_NUM;
  config.pin_d3       = Y5_GPIO_NUM;
  config.pin_d4       = Y6_GPIO_NUM;
  config.pin_d5       = Y7_GPIO_NUM;
  config.pin_d6       = Y8_GPIO_NUM;
  config.pin_d7       = Y9_GPIO_NUM;
  config.pin_xclk     = XCLK_GPIO_NUM;
  config.pin_pclk     = PCLK_GPIO_NUM;
  config.pin_vsync    = VSYNC_GPIO_NUM;
  config.pin_href     = HREF_GPIO_NUM;
  config.pin_sscb_sda = SIOD_GPIO_NUM;
  config.pin_sscb_scl = SIOC_GPIO_NUM;
  config.pin_pwdn     = PWDN_GPIO_NUM;
  config.pin_reset    = RESET_GPIO_NUM;
  config.xclk_freq_hz = 20000000;
  config.pixel_format = PIXFORMAT_JPEG;

  if (psramFound()) {
    config.frame_size   = FRAMESIZE_VGA;
    config.jpeg_quality = 12;
    config.fb_count     = 2;
  } else {
    config.frame_size   = FRAMESIZE_CIF;
    config.jpeg_quality = 14;
    config.fb_count     = 1;
  }

  if (esp_camera_init(&config) != ESP_OK) {
    Serial.println("[CAMERA] ERROR: Init Failed");
    return;
  }

  sensor_t *s = esp_camera_sensor_get();
  if (s) {
    s->set_framesize(s, FRAMESIZE_CIF);
  }

  Serial.println("[CAMERA] READY");
}

// ============================================================
// 13. WIFI MANAGER
// ============================================================

void startWifi() {
  Serial.print("\n[WIFI] Connecting to: ");
  Serial.println(ssid);

  WiFi.disconnect(true);
  delay(100);

  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  WiFi.setAutoReconnect(true);
  WiFi.persistent(true);
  WiFi.setTxPower(WIFI_POWER_11dBm);

  WiFi.begin(ssid, password);

  wifiStart = millis();
  dotTimer  = millis();
  wifiState = WIFI_CONNECTING;
}

void updateWifi() {
  switch (wifiState) {
    case WIFI_IDLE:
      if (millis() - wifiRetry > 2000) {
        startWifi();
      }
      break;

    case WIFI_CONNECTING:
      if (WiFi.status() == WL_CONNECTED) {
        Serial.println("\n[WIFI] CONNECTED!");
        Serial.print("[WIFI] IP: ");
        Serial.println(WiFi.localIP());

        wifiState = WIFI_CONNECTED;
        
        // Start Camera MJPEG Server
        startCameraServer();
      } else {
        if (millis() - dotTimer > 500) {
          Serial.print(".");
          dotTimer = millis();
        }

        if (millis() - wifiStart > 10000) {
          Serial.println("\n[WIFI] TIMEOUT");
          WiFi.disconnect(true);
          wifiState = WIFI_IDLE;
          wifiRetry = millis();
        }
      }
      break;

    case WIFI_CONNECTED:
      if (WiFi.status() != WL_CONNECTED) {
        Serial.println("\n[WIFI] DISCONNECTED");
        firebaseWasReady = false;
        wifiState = WIFI_IDLE;
        wifiRetry = millis();
        stopMotor();
      }
      break;
  }
}

// ============================================================
// 14. FIREBASE INITIALIZATION & CALLBACKS
// ============================================================

void firebaseCallback(AsyncResult &aResult) {
  if (aResult.isError()) {
    Serial.printf("[FIREBASE ERROR] %d | %s\n", aResult.error().code(), aResult.error().message().c_str());
  }
}

void startFirebase() {
  if (firebaseStarted) return;

  Serial.println("[FIREBASE] Initializing...");
  ssl_client.setInsecure();
  firebaseApp.setCallback(firebaseCallback);

  initializeApp(aClient, firebaseApp, getAuth(user_auth));
  firebaseApp.getApp<RealtimeDatabase>(Database);

  if (strlen(DATABASE_URL) > 0) {
    Database.url(DATABASE_URL);
  }

  firebaseStarted = true;
  Serial.println("[FIREBASE] Started");
}

bool firebaseReady() {
  if (!firebaseStarted) return false;
  if (!firebaseApp.ready()) {
    firebaseWasReady = false;
    return false;
  }
  if (!firebaseWasReady) {
    Serial.println("[FIREBASE] READY");
    firebaseWasReady = true;
  }
  return true;
}

// ============================================================
// 15. READ CONTROL FROM FIREBASE
// ============================================================

void readSpeed() {
  if (!firebaseReady()) return;
  Database.get(aClient, "/robot/control/speed", [](AsyncResult &r) {
    if (!r.isError() && r.available()) {
      speedValue = constrain(r.c_str()->toInt(), 0, 255);
      applyMotor();
    }
  });
}

void readDirection() {
  if (!firebaseReady()) return;
  Database.get(aClient, "/robot/control/direction", [](AsyncResult &r) {
    if (!r.isError() && r.available()) {
      directionValue = String(r.c_str());
      directionValue.replace("\"", "");
      applyMotor();
    }
  });
}

void readLight() {
  if (!firebaseReady()) return;
  // Flash Light (Pin 4)
  Database.get(aClient, "/robot/control/light", [](AsyncResult &r) {
    if (!r.isError() && r.available()) {
      String value = r.c_str();
      value.replace("\"", "");
      flashState = (value == "true");
      digitalWrite(FLASH_PIN, flashState ? HIGH : LOW);
    }
  });

  // Aux Light (Pin 2 / Auxiliary)
  Database.get(aClient, "/robot/control/aux_light", [](AsyncResult &r) {
    if (!r.isError() && r.available()) {
      String value = r.c_str();
      value.replace("\"", "");
      auxLightState = (value == "true");
      digitalWrite(AUX_LIGHT_PIN, auxLightState ? HIGH : LOW);
    }
  });
}

void updateControl() {
  if (!firebaseReady()) return;
  readSpeed();
  readDirection();
  readLight();
}

// ============================================================
// 16. SEND STATUS TELEMETRY TO FIREBASE
// ============================================================

void sendStatus() {
  if (!firebaseReady()) return;

  String ip = WiFi.localIP().toString();
  String json = "{";
  json += "\"connected\":true,";
  json += "\"ip\":\"" + ip + "\",";
  json += "\"speed\":" + String(speedValue) + ",";
  json += "\"direction\":\"" + directionValue + "\",";
  json += "\"light\":" + String(flashState ? "true" : "false") + ",";
  json += "\"aux_light\":" + String(auxLightState ? "true" : "false");
  json += "}";

  Database.set<object_t>(aClient, "/robot/status", object_t(json), [](AsyncResult &r) {
    if (r.isError()) {
      Serial.println("[STATUS] ERROR Send Telemetry");
    }
  });
}

// ============================================================
// 17. SETUP & MAIN LOOP
// ============================================================

void setup() {
  Serial.begin(115200);
  delay(500);

  Serial.println("\n================================");
  Serial.println("  ESP32-CAM RC ROBOT COCKPIT");
  Serial.println("================================\n");

  // Motor Init
  initMotors();

  // Light Pins
  pinMode(FLASH_PIN, OUTPUT);
  pinMode(AUX_LIGHT_PIN, OUTPUT);
  digitalWrite(FLASH_PIN, LOW);
  digitalWrite(AUX_LIGHT_PIN, LOW);

  // Camera Init
  initCamera();

  // WiFi Init
  wifiRetry = millis() - 2000;
  wifiState = WIFI_IDLE;

  // Firebase Init
  startFirebase();

  // Arduino OTA Init
  ArduinoOTA.setHostname("ESP32-CAM-ROBOT");
  ArduinoOTA.begin();
  Serial.println("[OTA] READY");
}

void loop() {
  updateWifi();
  ArduinoOTA.handle();

  if (wifiState == WIFI_CONNECTED) {
    firebaseApp.loop();
    unsigned long now = millis();

    // Read control polling
    if (now - lastControl > CONTROL_INTERVAL) {
      lastControl = now;
      updateControl();
    }

    // Send status polling
    if (now - lastStatus > STATUS_INTERVAL) {
      lastStatus = now;
      sendStatus();
    }
  }

  yield();
  delay(1);
}
