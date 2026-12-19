#include <Arduino.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <SPIFFS.h>
#include <WiFiManager.h>
#include <WebServer.h>
#include <LittleFS.h>
#include <ArduinoJson.h>
#include <ESPmDNS.h>
#include <ArduinoOTA.h>
#include <esp_partition.h>
#include <esp_task_wdt.h>
#include <ElegantOTA.h>
#include <WiFiClientSecure.h>
#include <ArduinoWebsockets.h>
#include <HTTPUpdate.h>
#include <Preferences.h>
#include <uri/UriBraces.h>

#if __has_include("secrets.h")
#include "secrets.h"
#endif

#ifndef GITHUB_PAT
#define GITHUB_PAT ""
#endif
#ifndef DEVICE_ID
#define DEVICE_ID "trial-unit-01"
#endif

#define FIRMWARE_VERSION "2.0.12"
#define WDT_TIMEOUT_SEC 30
#define GITHUB_MANIFEST_URL "https://raw.githubusercontent.com/baaboud55/Hydroponics_monitor/main/docs/ota/manifest.json"
#define GITHUB_ISSUES_API_URL "https://api.github.com/repos/baaboud55/Hydroponics_monitor/issues"
#define GITHUB_FALLBACK_FS_URL "https://raw.githubusercontent.com/baaboud55/Hydroponics_monitor/main/docs/ota/littlefs.bin"
#define CLOUD_HUB_URL "http://192.168.1.100:8000"

#include <HydroActuators.h>
#include <HydroSensors.h>
#include <HydroDosingPumps.h>
#include <HydroControl.h>

// Shift Register Pins
#define PIN_SR_DATA 26
#define PIN_SR_CLOCK 27
#define PIN_SR_LATCH 14
#define PIN_SR_CLEAR 12

// Dosing Pump Pins
#define PIN_DOSING_A 18
#define PIN_DOSING_B 19
#define PIN_DOSING_PH 21
#define PIN_DOSING_AUX 22

// Digital Expansion Port 0: DS18B20 water temp (OneWire needs bidirectional - use Out pin)
#define PIN_SENSOR_DS18B20 4
// Digital Expansion Port 1: DHT21/AM2301 air temp+humidity (data pin)
#define PIN_SENSOR_DHT 17
// DC Resistance / Water Level
#define PIN_SENSOR_LEVEL 32
// Current Sense (built into pump headers)
#define PIN_SENSOR_CURRENT 35
// pH Probe on pH BNC #0
#define PIN_SENSOR_PH 36
#define PIN_SENSOR_EC 34 // EC_0 is on pin 34
#define PIN_EC_M_GATE 25
#define PIN_EC_P_GATE 15

HydroActuators actuators(PIN_SR_DATA, PIN_SR_CLOCK, PIN_SR_LATCH, PIN_SR_CLEAR);
HydroDosingPumps dosingPumps(PIN_DOSING_A, PIN_DOSING_B, PIN_DOSING_PH, PIN_DOSING_AUX);
HydroSensors sensors(PIN_SENSOR_DS18B20, PIN_SENSOR_DHT, PIN_SENSOR_LEVEL, PIN_SENSOR_CURRENT, PIN_SENSOR_PH, PIN_SENSOR_EC, PIN_EC_M_GATE, PIN_EC_P_GATE);

HydroControl hydroControl(sensors, dosingPumps);
WebServer server(80);
Preferences cloudPrefs;
String currentFsVersion = "2.0.12";
int lastHarvestId = 0;
bool wdtEnabled = false;

static inline void feedWdt() {
    if (wdtEnabled) {
        esp_task_wdt_reset();
    }
}

using namespace websockets;
WebsocketsServer webSocket;
std::vector<WebsocketsClient> wsClients;

String getApiStateJson() {
    DynamicJsonDocument doc(2048);
    doc["firmware_version"] = FIRMWARE_VERSION;
    doc["fs_version"] = currentFsVersion;
    doc["last_harvest_id"] = lastHarvestId;
    doc["uptime_sec"] = millis() / 1000;
    doc["wifi_rssi"] = WiFi.RSSI();
    doc["local_ip"] = WiFi.localIP().toString();
    
    // Add partition diagnostics
    const esp_partition_t* app_part = esp_partition_find_first(ESP_PARTITION_TYPE_APP, ESP_PARTITION_SUBTYPE_ANY, NULL);
    const esp_partition_t* spiffs_part = esp_partition_find_first(ESP_PARTITION_TYPE_DATA, ESP_PARTITION_SUBTYPE_DATA_SPIFFS, NULL);
    doc["app_size"] = app_part ? app_part->size : 0;
    doc["spiffs_size"] = spiffs_part ? spiffs_part->size : 0;
    
    float waterTemp = sensors.getWaterTemp();
    float airTemp = sensors.getAirTemp();
    int waterLevel = sensors.getWaterLevel();

    doc["ph"] = sensors.getPH();
    doc["ec"] = sensors.getEC();
    // Provide both camelCase and snake_case keys for full frontend/backend compatibility
    doc["waterTemp"] = waterTemp;
    doc["water_temp"] = waterTemp;
    doc["airTemp"] = airTemp;
    doc["air_temp"] = airTemp;
    doc["humidity"] = sensors.getHumidity();
    doc["waterLevel"] = waterLevel;
    doc["water_level"] = waterLevel;
    doc["main_pump"] = (actuators.getRegisterState() & (1 << 8)) ? true : false;
    
    // Debug & Probe Health variables
    doc["ec_R"] = sensors.getLastEcR();
    doc["ec_V"] = sensors.getLastEcV();
    doc["ec_sum"] = sensors.getLastEcSum();
    doc["ec0_mv"] = sensors.getEc0Mv();
    doc["ec1_mv"] = sensors.getEc1Mv();
    doc["dcr0_ohm"] = sensors.getDcr0Ohm();
    doc["dcr1_ohm"] = sensors.getDcr1Ohm();
    doc["ph_mv"] = sensors.getPhMv();
    doc["ph_ok"] = sensors.isPhOk();
    doc["ec_ok"] = sensors.isEcOk();
    doc["temp_ok"] = sensors.isTempOk();

    JsonObject sensor_health = doc.createNestedObject("sensor_health");
    sensor_health["ph_ok"] = sensors.isPhOk();
    sensor_health["ec_ok"] = sensors.isEcOk();
    sensor_health["temp_ok"] = sensors.isTempOk();

    JsonObject daily_dose = doc.createNestedObject("daily_dose_ml");
    daily_dose["ph"] = hydroControl.getDailyPhDoseMl();
    daily_dose["ec"] = hydroControl.getDailyEcDoseMl();

    JsonObject cal_debug = doc.createNestedObject("cal_debug");
    cal_debug["ph_vref"] = sensors.getPhIntercept();
    cal_debug["ph_slope"] = sensors.getPhSlope();
    cal_debug["ec_k"] = sensors.getEcSlope();
    
    // Pump statuses
    JsonArray pumps = doc.createNestedArray("pumps");
    for (int i = 0; i < 4; i++) {
        JsonObject pump = pumps.createNestedObject();
        pump["id"] = i;
        pump["speed"] = dosingPumps.getSpeed(i);
        pump["is_dosing"] = dosingPumps.isDosing(i);
        pump["flow_rate_ml_s"] = hydroControl.getPumpFlowRate(i);
    }

    // Automation Config
    JsonObject auto_config = doc.createNestedObject("automation_config");
    JsonObject targets = auto_config.createNestedObject("targets");
    targets["ph"] = hydroControl.getPhTarget();
    targets["ec"] = hydroControl.getEcTarget();
    
    JsonObject tolerances = auto_config.createNestedObject("tolerances");
    tolerances["ph"] = hydroControl.getPhTolerance();
    tolerances["ec"] = hydroControl.getEcTolerance();
    
    JsonObject enabled = auto_config.createNestedObject("enabled");
    enabled["ph"] = hydroControl.isPhEnabled();
    enabled["ec"] = hydroControl.isEcEnabled();
    
    auto_config["active_crop"] = hydroControl.getActiveCrop();

    String response;
    serializeJson(doc, response);
    return response;
}

void handleApiState() {
    String response = getApiStateJson();
    server.sendHeader("Access-Control-Allow-Origin", "*");
    server.send(200, "application/json", response);
}

void handleApiConfig() {
    StaticJsonDocument<768> doc;
    JsonObject targets = doc.createNestedObject("targets");
    targets["ph"] = hydroControl.getPhTarget();
    targets["ec"] = hydroControl.getEcTarget();
    
    JsonObject tolerances = doc.createNestedObject("tolerances");
    tolerances["ph"] = hydroControl.getPhTolerance();
    tolerances["ec"] = hydroControl.getEcTolerance();
    
    JsonObject enabled = doc.createNestedObject("enabled");
    enabled["ph"] = hydroControl.isPhEnabled();
    enabled["ec"] = hydroControl.isEcEnabled();

    doc["active_crop"] = hydroControl.getActiveCrop();
    JsonArray flowRates = doc.createNestedArray("pump_flow_rates");
    for (int i = 0; i < 4; i++) {
        flowRates.add(hydroControl.getPumpFlowRate(i));
    }

    String response;
    serializeJson(doc, response);
    server.sendHeader("Access-Control-Allow-Origin", "*");
    server.send(200, "application/json", response);
}

void handleApiConfigParameter() {
    if (server.method() == HTTP_OPTIONS) {
        server.sendHeader("Access-Control-Allow-Origin", "*");
        server.sendHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
        server.sendHeader("Access-Control-Allow-Headers", "Content-Type");
        server.send(204);
        return;
    }
    
    if (server.hasArg("plain") == false) {
        server.sendHeader("Access-Control-Allow-Origin", "*");
        server.send(400, "text/plain", "Body not received");
        return;
    }
    
    String body = server.arg("plain");
    StaticJsonDocument<256> doc;
    DeserializationError error = deserializeJson(doc, body);
    
    if (error) {
        server.sendHeader("Access-Control-Allow-Origin", "*");
        server.send(400, "text/plain", "Invalid JSON");
        return;
    }
    
    const char* parameter = doc["parameter"];
    if (!parameter) {
        server.sendHeader("Access-Control-Allow-Origin", "*");
        server.send(400, "text/plain", "Missing parameter");
        return;
    }
    
    if (strcmp(parameter, "ph") == 0) {
        float target = doc.containsKey("target") ? doc["target"].as<float>() : hydroControl.getPhTarget();
        float tol = doc.containsKey("tolerance") ? doc["tolerance"].as<float>() : hydroControl.getPhTolerance();
        bool en = doc.containsKey("enabled") ? doc["enabled"].as<bool>() : hydroControl.isPhEnabled();
        
        hydroControl.setPhTarget(target, tol);
        hydroControl.enableAutomation(en, hydroControl.isEcEnabled());
        hydroControl.saveConfig();
    } 
    else if (strcmp(parameter, "ec") == 0) {
        float target = doc.containsKey("target") ? doc["target"].as<float>() : hydroControl.getEcTarget();
        float tol = doc.containsKey("tolerance") ? doc["tolerance"].as<float>() : hydroControl.getEcTolerance();
        bool en = doc.containsKey("enabled") ? doc["enabled"].as<bool>() : hydroControl.isEcEnabled();
        
        hydroControl.setEcTarget(target, tol);
        hydroControl.enableAutomation(hydroControl.isPhEnabled(), en);
        hydroControl.saveConfig();
    }
    
    server.sendHeader("Access-Control-Allow-Origin", "*");
    server.send(200, "application/json", "{\"status\":\"ok\"}");
}

bool postTelemetryToGitHub(int harvestId) {
    if (WiFi.status() != WL_CONNECTED) return false;

    String cloudUrl = cloudPrefs.getString("cloud_url", "");
    String deviceKey = cloudPrefs.getString("device_key", "");
    String ghToken = cloudPrefs.getString("gh_token", GITHUB_PAT);
    String deviceId = cloudPrefs.getString("device_id", DEVICE_ID);
    String stateJson = getApiStateJson();

    // Priority 1: Kalaa Multi-Device Fleet Cloud Hub (per-device X-Device-Key auth)
    if (cloudUrl.length() > 0 && deviceKey.length() > 0) {
        String endpoint = cloudUrl + "/api/v1/devices/" + deviceId + "/telemetry";
        HTTPClient http;
        int code = -1;
        if (endpoint.startsWith("https://")) {
            WiFiClientSecure secureClient;
            secureClient.setInsecure();
            http.begin(secureClient, endpoint);
            http.addHeader("Content-Type", "application/json");
            http.addHeader("X-Device-Key", deviceKey);
            code = http.POST(stateJson);
            http.end();
        } else {
            WiFiClient client;
            http.begin(client, endpoint);
            http.addHeader("Content-Type", "application/json");
            http.addHeader("X-Device-Key", deviceKey);
            code = http.POST(stateJson);
            http.end();
        }
        Serial.printf("Kalaa Cloud Hub telemetry POST (%s): %d\n", endpoint.c_str(), code);
        return (code >= 200 && code < 300);
    }

    if (ghToken.length() == 0) {
        Serial.println("No Kalaa Cloud Key or GitHub PAT configured; falling back to local hub report...");
        WiFiClient client;
        HTTPClient http;
        http.begin(client, CLOUD_HUB_URL "/api/telemetry/report");
        http.addHeader("Content-Type", "application/json");
        int code = http.POST(stateJson);
        http.end();
        return (code >= 200 && code < 300);
    }

    WiFiClientSecure secureClient;
    secureClient.setInsecure();
    HTTPClient http;
    http.begin(secureClient, GITHUB_ISSUES_API_URL);
    http.addHeader("Authorization", "Bearer " + ghToken);
    http.addHeader("Accept", "application/vnd.github+json");
    http.addHeader("User-Agent", "Hydromonitor-ESP32");
    http.addHeader("Content-Type", "application/json");

    DynamicJsonDocument issueDoc(2048);
    issueDoc["title"] = "[Telemetry Harvest #" + String(harvestId) + "] Device: " + deviceId + " (FW " + String(FIRMWARE_VERSION) + ")";

    String body = "### On-Demand Telemetry Snapshot\n";
    body += "- **Device ID:** `" + deviceId + "`\n";
    body += "- **Harvest ID:** `#" + String(harvestId) + "`\n";
    body += "- **Firmware / UI Version:** `" + String(FIRMWARE_VERSION) + "` / `" + currentFsVersion + "`\n";
    body += "- **Uptime:** `" + String(millis() / 1000) + "s` | **WiFi RSSI:** `" + String(WiFi.RSSI()) + " dBm` | **Local IP:** `" + WiFi.localIP().toString() + "`\n\n";
    body += "#### Sensor Readings\n";
    body += "| Parameter | Value |\n|---|---|\n";
    body += "| pH | `" + String(sensors.getPH(), 2) + "` (Target: `" + String(hydroControl.getPhTarget(), 2) + "`) |\n";
    body += "| EC | `" + String(sensors.getEC(), 2) + " mS/cm` (Target: `" + String(hydroControl.getEcTarget(), 2) + "`) |\n";
    body += "| Water Temp | `" + String(sensors.getWaterTemp(), 1) + " °C` |\n";
    body += "| Air Temp / Humidity | `" + String(sensors.getAirTemp(), 1) + " °C` / `" + String(sensors.getHumidity(), 1) + " %` |\n";
    body += "| Water Level | `" + String(sensors.isWaterLevelOk() ? "OK (100%)" : "LOW (0%)") + "` |\n";
    body += "| Main Pump | `" + String((actuators.getRegisterState() & (1 << 8)) ? "ON" : "OFF") + "` |\n\n";
    body += "#### Raw Diagnostic JSON\n```json\n" + stateJson + "\n```\n";

    issueDoc["body"] = body;
    JsonArray labels = issueDoc.createNestedArray("labels");
    labels.add("telemetry");

    String requestBody;
    serializeJson(issueDoc, requestBody);

    int httpResponseCode = http.POST(requestBody);
    Serial.printf("GitHub Telemetry Issue POST status: %d\n", httpResponseCode);
    http.end();

    return (httpResponseCode == 201 || httpResponseCode == 200);
}

static bool isNewerVersion(const String& remote, const String& local) {
    int rMaj = 0, rMin = 0, rPat = 0;
    int lMaj = 0, lMin = 0, lPat = 0;
    if (sscanf(remote.c_str(), "%d.%d.%d", &rMaj, &rMin, &rPat) != 3) return false;
    if (sscanf(local.c_str(), "%d.%d.%d", &lMaj, &lMin, &lPat) != 3) return true;
    if (rMaj != lMaj) return rMaj > lMaj;
    if (rMin != lMin) return rMin > lMin;
    return rPat > lPat;
}

void syncWithGitHub() {
    if (WiFi.status() != WL_CONNECTED) return;
    if (dosingPumps.isAnyDosing()) {
        Serial.println("Deferring GitHub sync: dosing pump active.");
        return;
    }

    feedWdt();
    WiFiClientSecure secureClient;
    secureClient.setInsecure();
    HTTPClient http;
    http.setTimeout(10000);

    String url = String(GITHUB_MANIFEST_URL) + "?t=" + String(millis());
    Serial.println("Checking GitHub manifest: " + url);
    http.begin(secureClient, url);
    http.addHeader("Cache-Control", "no-cache");
    int httpResponseCode = http.GET();
    feedWdt();

    if (httpResponseCode != 200) {
        Serial.printf("Manifest check failed (%d): %s\n", httpResponseCode, http.errorToString(httpResponseCode).c_str());
        http.end();
        return;
    }

    String payload = http.getString();
    http.end();

    StaticJsonDocument<768> doc;
    DeserializationError error = deserializeJson(doc, payload);
    if (error) {
        Serial.printf("Manifest JSON parse error: %s\n", error.c_str());
        return;
    }

    // 1. On-Demand Data Harvesting
    if (doc.containsKey("harvest_id")) {
        int remoteHarvestId = doc["harvest_id"].as<int>();
        if (remoteHarvestId > lastHarvestId) {
            Serial.printf("On-demand harvest requested (remote #%d > local #%d)\n", remoteHarvestId, lastHarvestId);
            feedWdt();
            if (postTelemetryToGitHub(remoteHarvestId)) {
                lastHarvestId = remoteHarvestId;
                cloudPrefs.putInt("harvest_id", lastHarvestId);
                Serial.printf("Harvest #%d completed and saved.\n", lastHarvestId);
            }
            feedWdt();
        }
    }

    // 2. Automatic Web Dashboard (LittleFS) OTA Update (upgrade-only, never downgrades local dev builds)
    if (doc.containsKey("fs_version") && doc.containsKey("fs_url")) {
        String remoteFsVersion = doc["fs_version"].as<String>();
        String fsUrl = doc["fs_url"].as<String>();
        if (remoteFsVersion.length() > 0 && isNewerVersion(remoteFsVersion, currentFsVersion)) {
            Serial.printf("New Web UI version available (%s -> %s). Downloading from %s\n",
                          currentFsVersion.c_str(), remoteFsVersion.c_str(), fsUrl.c_str());
            feedWdt();
            LittleFS.end();
            httpUpdate.rebootOnUpdate(false);
            t_httpUpdate_return ret = httpUpdate.updateSpiffs(secureClient, fsUrl);
            feedWdt();
            if (ret == HTTP_UPDATE_OK) {
                currentFsVersion = remoteFsVersion;
                cloudPrefs.putString("fs_version", currentFsVersion);
                Serial.println("Web UI updated successfully!");
                // If firmware also needs updating, continue; otherwise reboot now to mount cleanly
                String remoteFwVersion = doc["fw_version"] | FIRMWARE_VERSION;
                if (!isNewerVersion(remoteFwVersion, String(FIRMWARE_VERSION))) {
                    Serial.println("Rebooting to apply new Web UI...");
                    ESP.restart();
                }
            } else {
                Serial.printf("Web UI update failed (%d): %s\n", httpUpdate.getLastError(), httpUpdate.getLastErrorString().c_str());
                LittleFS.begin(false);
            }
        }
    }

    // 3. Automatic Firmware OTA Update (upgrade-only, never downgrades local dev builds)
    if (doc.containsKey("fw_version") && doc.containsKey("fw_url")) {
        String remoteFwVersion = doc["fw_version"].as<String>();
        String fwUrl = doc["fw_url"].as<String>();
        if (remoteFwVersion.length() > 0 && isNewerVersion(remoteFwVersion, String(FIRMWARE_VERSION))) {
            Serial.printf("New Firmware version available (%s -> %s). Updating from %s\n",
                          FIRMWARE_VERSION, remoteFwVersion.c_str(), fwUrl.c_str());
            feedWdt();
            httpUpdate.rebootOnUpdate(true);
            t_httpUpdate_return ret = httpUpdate.update(secureClient, fwUrl);
            feedWdt();
            if (ret == HTTP_UPDATE_FAILED) {
                Serial.printf("Firmware update failed (%d): %s\n", httpUpdate.getLastError(), httpUpdate.getLastErrorString().c_str());
            }
        }
    }
    feedWdt();
}

void setup() {
    Serial.begin(115200);
    Serial.println("\n\nHydroponic Standalone System - Booting...");

    cloudPrefs.begin("cloud", false);
    currentFsVersion = cloudPrefs.getString("fs_version", FIRMWARE_VERSION);
    lastHarvestId = cloudPrefs.getInt("harvest_id", 0);

    // Initialize Hardware
    actuators.begin();
    dosingPumps.begin();
    sensors.begin();
    hydroControl.begin();

    // Mount LittleFS with formatOnFail=false so transient errors NEVER wipe the dashboard
    bool fsMounted = LittleFS.begin(false);
    if (!fsMounted) {
        Serial.println("LittleFS mount failed (unformatted or size mismatch); will attempt Auto-Recovery...");
    } else {
        Serial.println("LittleFS Mounted Successfully");
    }

    WiFiManager wm;
    bool res = wm.autoConnect("HydroMisc-Setup", "password");
    if(!res) {
        Serial.println("Failed to connect to WiFi");
    } else {
        Serial.print("Connected! IP Address: ");
        Serial.println(WiFi.localIP());
    }

    // --- AUTO-RECOVERY ---
    // If the web UI is missing or failed to mount, download and flash the exact 960KB filesystem from GitHub
    bool hasIndex = fsMounted && LittleFS.exists("/index.html");
    if (!hasIndex) {
        Serial.println("Filesystem corrupted or missing index.html! Initiating GitHub Auto-Recovery...");
        WiFiClientSecure secureClient;
        secureClient.setInsecure();
        if (fsMounted) LittleFS.end();
        httpUpdate.rebootOnUpdate(false);
        t_httpUpdate_return ret = httpUpdate.updateSpiffs(secureClient, GITHUB_FALLBACK_FS_URL);
        if (ret == HTTP_UPDATE_OK) {
            Serial.println("Filesystem recovered from GitHub successfully! Rebooting...");
            ESP.restart();
        } else {
            Serial.printf("Filesystem recovery failed! Error: %s\n", httpUpdate.getLastErrorString().c_str());
            LittleFS.begin(true);
        }
    }

    if (MDNS.begin("hydromonitor")) {
        Serial.println("MDNS responder started at http://hydromonitor.local");
        MDNS.addService("http", "tcp", 80);
    } else {
        Serial.println("Error setting up MDNS responder!");
    }

    // Configure ArduinoOTA
    ArduinoOTA.setHostname("hydromonitor");
    ArduinoOTA.onStart([]() {
        String type;
        if (ArduinoOTA.getCommand() == U_FLASH) {
            type = "sketch";
        } else { // U_SPIFFS / U_LITTLEFS
            type = "filesystem";
            Serial.println("Start updating filesystem");
            server.stop();
            // NOTE: if updating SPIFFS this would be the place to unmount SPIFFS using SPIFFS.end()
            LittleFS.end();
        }
        Serial.println("Start updating " + type);
    });
    ArduinoOTA.onEnd([]() {
        Serial.println("\nEnd");
    });
    ArduinoOTA.onProgress([](unsigned int progress, unsigned int total) {
        feedWdt();
        Serial.printf("Progress: %u%%\r", (progress / (total / 100)));
    });
    ArduinoOTA.onError([](ota_error_t error) {
        Serial.printf("Error[%u]: ", error);
        if (error == OTA_AUTH_ERROR) Serial.println("Auth Failed");
        else if (error == OTA_BEGIN_ERROR) Serial.println("Begin Failed");
        else if (error == OTA_CONNECT_ERROR) Serial.println("Connect Failed");
        else if (error == OTA_RECEIVE_ERROR) Serial.println("Receive Failed");
        else if (error == OTA_END_ERROR) Serial.println("End Failed");
    });
    ArduinoOTA.begin();

    ElegantOTA.begin(&server);    // Start ElegantOTA

    // --- WebSockets ---
    webSocket.listen(81);

    // --- Universal File Router & CORS ---
    server.onNotFound([]() {
        String path = server.uri();
        if (server.method() == HTTP_OPTIONS) {
            server.sendHeader("Access-Control-Allow-Origin", "*");
            server.sendHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
            server.sendHeader("Access-Control-Allow-Headers", "Content-Type");
            server.send(204);
            return;
        }

        if (path == "/") path = "/index.html";

        bool isGz = false;
        if (!LittleFS.exists(path) && LittleFS.exists(path + ".gz")) {
            path += ".gz";
            isGz = true;
        }

        if (LittleFS.exists(path)) {
            File file = LittleFS.open(path, "r");
            String contentType = "text/plain";
            if (path.endsWith(".html")) contentType = "text/html";
            else if (path.endsWith(".css") || path.endsWith(".css.gz")) contentType = "text/css";
            else if (path.endsWith(".js") || path.endsWith(".js.gz")) contentType = "application/javascript";
            else if (path.endsWith(".png")) contentType = "image/png";
            else if (path.endsWith(".jpg")) contentType = "image/jpeg";
            else if (path.endsWith(".webp")) contentType = "image/webp";
            
            // streamFile automatically handles gzip headers for .gz files
            server.streamFile(file, contentType);
            file.close();
            return;
        }
        server.send(404, "text/plain", "Not found");
    });


    // --- API Endpoints ---
    server.on("/api/state", HTTP_GET, handleApiState);
    server.on("/api/config", HTTP_GET, handleApiConfig);
    server.on("/api/config/parameter", HTTP_POST, handleApiConfigParameter);
    
    // Actuators
    server.on(UriBraces("/api/actuators/solenoid/{}/{}"), HTTP_POST, []() {
        int index = server.pathArg(0).toInt();
        String stateStr = server.pathArg(1);
        actuators.setSolenoid(index, (stateStr == "1" || stateStr == "true"));
        actuators.commit();
        server.sendHeader("Access-Control-Allow-Origin", "*");
        server.send(200, "application/json", "{\"status\":\"ok\"}");
    });

    server.on(UriBraces("/api/actuators/pump/{}/{}"), HTTP_POST, []() {
        int index = server.pathArg(0).toInt();
        String stateStr = server.pathArg(1);
        actuators.setPump(index, (stateStr == "1" || stateStr == "true"));
        actuators.commit();
        server.sendHeader("Access-Control-Allow-Origin", "*");
        server.send(200, "application/json", "{\"status\":\"ok\"}");
    });

    server.on(UriBraces("/api/actuators/main_pump/{}"), HTTP_POST, []() {
        String stateStr = server.pathArg(0);
        actuators.setBigPump(stateStr == "1" || stateStr == "true");
        actuators.commit();
        server.sendHeader("Access-Control-Allow-Origin", "*");
        server.send(200, "application/json", "{\"status\":\"ok\"}");
    });

    // Dosing & Calibration
    server.on("/api/dosing/manual", HTTP_POST, []() {
        if (!server.hasArg("plain")) {
            server.sendHeader("Access-Control-Allow-Origin", "*");
            server.send(400, "text/plain", "Missing body");
            return;
        }
        StaticJsonDocument<256> doc;
        if (deserializeJson(doc, server.arg("plain"))) {
            server.sendHeader("Access-Control-Allow-Origin", "*");
            server.send(400, "text/plain", "Invalid JSON");
            return;
        }
        int pump_index = doc["pump_index"] | -1;
        long duration_ms = doc["duration_ms"] | 0;
        if (pump_index < 0 || pump_index > 3 || duration_ms <= 0) {
            server.sendHeader("Access-Control-Allow-Origin", "*");
            server.send(400, "application/json", "{\"error\":\"Invalid pump_index (0-3) or duration_ms\"}");
            return;
        }
        // Hardware PWM limitation: pumps always run at 100% speed; dose() enforces 60s safety ceiling
        dosingPumps.dose((uint8_t)pump_index, (unsigned long)duration_ms, 100);
        server.sendHeader("Access-Control-Allow-Origin", "*");
        server.send(200, "application/json", "{\"status\":\"ok\"}");
    });
    
    server.on("/api/dosing/reset", HTTP_POST, []() {
        hydroControl.resetControllers();
        server.sendHeader("Access-Control-Allow-Origin", "*");
        server.send(200, "application/json", "{\"status\":\"ok\"}");
    });

    server.on("/api/calibrate", HTTP_POST, []() {
        if (!server.hasArg("plain")) {
            server.sendHeader("Access-Control-Allow-Origin", "*");
            server.send(400, "text/plain", "Missing body");
            return;
        }
        StaticJsonDocument<256> doc;
        if (deserializeJson(doc, server.arg("plain"))) {
            server.sendHeader("Access-Control-Allow-Origin", "*");
            server.send(400, "text/plain", "Invalid JSON");
            return;
        }
        sensors.processCalibration(doc["sensor"].as<String>(), doc["command"].as<String>());
        server.sendHeader("Access-Control-Allow-Origin", "*");
        server.send(200, "application/json", "{\"status\":\"ok\"}");
    });

    // Pump Flow-Rate Calibration (ml/sec per pump 0-3, persisted to NVS)
    server.on("/api/config/pump_flow", HTTP_POST, []() {
        if (!server.hasArg("plain")) {
            server.sendHeader("Access-Control-Allow-Origin", "*");
            server.send(400, "text/plain", "Missing body");
            return;
        }
        StaticJsonDocument<256> doc;
        if (deserializeJson(doc, server.arg("plain"))) {
            server.sendHeader("Access-Control-Allow-Origin", "*");
            server.send(400, "text/plain", "Invalid JSON");
            return;
        }
        int pump_index = -1;
        if (doc.containsKey("pump_index")) pump_index = doc["pump_index"].as<int>();
        else if (doc.containsKey("pump")) pump_index = doc["pump"].as<int>();
        else if (doc.containsKey("id")) pump_index = doc["id"].as<int>();

        float flow_rate = 0.0f;
        if (doc.containsKey("flow_rate_ml_s")) flow_rate = doc["flow_rate_ml_s"].as<float>();
        else if (doc.containsKey("flow_rate")) flow_rate = doc["flow_rate"].as<float>();
        else if (doc.containsKey("ml_per_sec")) flow_rate = doc["ml_per_sec"].as<float>();

        if (pump_index < 0 || pump_index > 3 || flow_rate <= 0.0f) {
            server.sendHeader("Access-Control-Allow-Origin", "*");
            server.send(400, "application/json", "{\"error\":\"Invalid pump_index (0-3) or flow_rate_ml_s (> 0)\"}");
            return;
        }

        hydroControl.setPumpFlowRate((uint8_t)pump_index, flow_rate);
        hydroControl.saveConfig();

        StaticJsonDocument<128> resp;
        resp["status"] = "ok";
        resp["pump_index"] = pump_index;
        resp["flow_rate_ml_s"] = hydroControl.getPumpFlowRate((uint8_t)pump_index);
        String out;
        serializeJson(resp, out);
        server.sendHeader("Access-Control-Allow-Origin", "*");
        server.send(200, "application/json", out);
    });

    // Active Crop Selection (persisted to NVS)
    server.on(UriBraces("/api/config/crop/{}"), HTTP_POST, []() {
        String cropId = server.pathArg(0);
        if (cropId == "none") cropId = "";
        hydroControl.setActiveCrop(cropId);
        hydroControl.saveConfig();
        StaticJsonDocument<128> resp;
        resp["status"] = "ok";
        resp["active_crop"] = hydroControl.getActiveCrop();
        String out;
        serializeJson(resp, out);
        server.sendHeader("Access-Control-Allow-Origin", "*");
        server.send(200, "application/json", out);
    });

    server.on("/api/dosing/history", HTTP_GET, []() {
        server.sendHeader("Access-Control-Allow-Origin", "*");
        server.send(200, "application/json", "{\"history\":[]}");
    });

    server.on("/api/history", HTTP_GET, []() {
        server.sendHeader("Access-Control-Allow-Origin", "*");
        server.send(200, "application/json", "[]");
    });

    server.on("/api/fs", HTTP_GET, []() {
        String result = "Filesystem Contents:\n";
        File root = LittleFS.open("/");
        if (!root || !root.isDirectory()) {
            server.send(500, "text/plain", "Failed to open root");
            return;
        }
        File file = root.openNextFile();
        while (file) {
            result += String(file.name()) + " (" + String(file.size()) + " bytes)\n";
            if (file.isDirectory()) {
                File dir = LittleFS.open("/" + String(file.name()));
                File subFile = dir.openNextFile();
                while (subFile) {
                    result += "  " + String(subFile.name()) + " (" + String(subFile.size()) + " bytes)\n";
                    subFile = dir.openNextFile();
                }
            }
            file = root.openNextFile();
        }
        server.send(200, "text/plain", result);
    });



    server.on("/api/flash_fs", HTTP_POST, []() {
        bool ok = !Update.hasError();
        server.sendHeader("Connection", "close");
        server.send(ok ? 200 : 500, "text/plain", ok ? "OK" : "FAIL");
        delay(200);
        if (ok) ESP.restart();
    }, []() {
        HTTPUpload& upload = server.upload();
        if (upload.status == UPLOAD_FILE_START) {
            Serial.println("Custom FS OTA: Stopping LittleFS");
            LittleFS.end();
            const esp_partition_t* spiffs_part = esp_partition_find_first(ESP_PARTITION_TYPE_DATA, ESP_PARTITION_SUBTYPE_DATA_SPIFFS, NULL);
            size_t partSize = spiffs_part ? spiffs_part->size : UPDATE_SIZE_UNKNOWN;
            if (!Update.begin(partSize, U_SPIFFS)) {
                Update.printError(Serial);
            }
        } else if (upload.status == UPLOAD_FILE_WRITE) {
            feedWdt();
            if (Update.write(upload.buf, upload.currentSize) != upload.currentSize) {
                Update.printError(Serial);
            }
        } else if (upload.status == UPLOAD_FILE_END) {
            if (Update.end(true)) {
                cloudPrefs.putString("fs_version", FIRMWARE_VERSION);
                Serial.printf("Custom FS OTA Success: %u bytes\n", upload.totalSize);
            } else {
                Update.printError(Serial);
                LittleFS.begin(false);
            }
        }
    });

    server.on("/api/flash_fw", HTTP_POST, []() {
        bool ok = !Update.hasError();
        server.sendHeader("Connection", "close");
        server.send(ok ? 200 : 500, "text/plain", ok ? "OK" : "FAIL");
        delay(200);
        if (ok) ESP.restart();
    }, []() {
        HTTPUpload& upload = server.upload();
        if (upload.status == UPLOAD_FILE_START) {
            Serial.printf("Custom FW OTA Start: %s\n", upload.filename.c_str());
            if (!Update.begin(UPDATE_SIZE_UNKNOWN, U_FLASH)) {
                Update.printError(Serial);
            }
        } else if (upload.status == UPLOAD_FILE_WRITE) {
            feedWdt();
            if (Update.write(upload.buf, upload.currentSize) != upload.currentSize) {
                Update.printError(Serial);
            }
        } else if (upload.status == UPLOAD_FILE_END) {
            if (Update.end(true)) {
                Serial.printf("Custom FW OTA Success: %u bytes\n", upload.totalSize);
            } else {
                Update.printError(Serial);
            }
        }
    });

    server.on("/api/cloud/config", HTTP_POST, []() {
        if (!server.hasArg("plain")) {
            server.sendHeader("Access-Control-Allow-Origin", "*");
            server.send(400, "text/plain", "Missing body");
            return;
        }
        StaticJsonDocument<512> doc;
        if (deserializeJson(doc, server.arg("plain"))) {
            server.sendHeader("Access-Control-Allow-Origin", "*");
            server.send(400, "text/plain", "Invalid JSON");
            return;
        }
        if (doc.containsKey("gh_token")) {
            cloudPrefs.putString("gh_token", doc["gh_token"].as<String>());
        }
        if (doc.containsKey("device_id")) {
            cloudPrefs.putString("device_id", doc["device_id"].as<String>());
        }
        if (doc.containsKey("cloud_url")) {
            cloudPrefs.putString("cloud_url", doc["cloud_url"].as<String>());
        }
        if (doc.containsKey("device_key")) {
            cloudPrefs.putString("device_key", doc["device_key"].as<String>());
        }
        server.sendHeader("Access-Control-Allow-Origin", "*");
        server.send(200, "application/json", "{\"status\":\"ok\"}");
    });

    server.on("/api/cloud/sync", HTTP_POST, []() {
        if (dosingPumps.isAnyDosing()) {
            server.sendHeader("Access-Control-Allow-Origin", "*");
            server.send(409, "application/json", "{\"status\":\"busy\",\"message\":\"Dosing pump active; retry shortly\"}");
            return;
        }
        server.sendHeader("Access-Control-Allow-Origin", "*");
        server.send(200, "application/json", "{\"status\":\"syncing\"}");
        feedWdt();
        syncWithGitHub();
        feedWdt();
    });

    server.on("/api/system/reset_wifi", HTTP_POST, []() {
        dosingPumps.stopAll();
        server.sendHeader("Access-Control-Allow-Origin", "*");
        server.send(200, "application/json", "{\"status\":\"ok\",\"message\":\"Resetting WiFi and rebooting into HydroMisc-Setup hotspot...\"}");
        feedWdt();
        delay(500);
        WiFiManager wm;
        wm.resetSettings();
        WiFi.disconnect(true, true);
        delay(500);
        ESP.restart();
    });

    server.on("/api/system/factory_reset", HTTP_POST, []() {
        dosingPumps.stopAll();
        sensors.processCalibration("ph", "cal,clear");
        sensors.processCalibration("ec", "cal,clear");
        hydroControl.factoryReset();
        cloudPrefs.clear();
        server.sendHeader("Access-Control-Allow-Origin", "*");
        server.send(200, "application/json", "{\"status\":\"ok\",\"message\":\"Factory reset complete. Rebooting into HydroMisc-Setup hotspot...\"}");
        feedWdt();
        delay(500);
        WiFiManager wm;
        wm.resetSettings();
        WiFi.disconnect(true, true);
        delay(500);
        ESP.restart();
    });

    // Feed WDT during HTTP OTA downloads
    httpUpdate.onProgress([](int cur, int total) {
        (void)cur;
        (void)total;
        feedWdt();
    });

    server.begin();
    Serial.println("HTTP server started");

    // Enable ESP32 Hardware Task Watchdog (after WiFiManager portal & Auto-Recovery finish)
    esp_task_wdt_init(WDT_TIMEOUT_SEC, true);
    esp_task_wdt_add(NULL);
    wdtEnabled = true;
    Serial.printf("Hardware Watchdog enabled (%d s timeout)\n", WDT_TIMEOUT_SEC);
}

void loop() {
    feedWdt();
    server.handleClient();
    ArduinoOTA.handle();

    // Accept new websocket connections
    if (webSocket.poll()) {
        WebsocketsClient client = webSocket.accept();
        if (client.available()) {
            Serial.println("WS Client Connected!");
            wsClients.push_back(client);
        }
    }

    // Cleanup disconnected clients and poll active ones
    for (size_t i = 0; i < wsClients.size(); i++) {
        if (!wsClients[i].available()) {
            wsClients.erase(wsClients.begin() + i);
            i--;
        } else {
            wsClients[i].poll();
        }
    }
    
    if (!sensors.isWaterLevelOk()) {
        actuators.setPump(0, false);
        actuators.setBigPump(false);
        actuators.commit();
        if (dosingPumps.isAnyDosing()) {
            dosingPumps.stopAll(); // EMERGENCY STOP
        }
    }
    
    // Always update dosing pumps so timers can run and stop pumps safely
    dosingPumps.update();

    sensors.update();
    hydroControl.update(); // Run autonomous PID loop

    // --- Main Pump Automatic Cycle ---
    static unsigned long lastPumpChange = millis();
    static bool autoPumpState = false;
    unsigned long now_ms = millis();
    
    // 5 minutes ON (300,000 ms), 30 minutes OFF (1,800,000 ms)
    unsigned long currentInterval = autoPumpState ? 300000 : 1800000;
    
    if (now_ms - lastPumpChange >= currentInterval) {
        lastPumpChange = now_ms;
        autoPumpState = !autoPumpState;
        
        // Only turn on if water level is OK
        if (autoPumpState && !sensors.isWaterLevelOk()) {
            autoPumpState = false; // Cancel turn-on if empty
        }
        
        actuators.setBigPump(autoPumpState);
        actuators.commit();
        Serial.printf("Auto Pump Cycle: %s\n", autoPumpState ? "ON" : "OFF");
    }

    // Status LED blink & WS Broadcast
    static unsigned long lastBlink = 0;
    static bool ledState = false;
    if (millis() - lastBlink > 1000) {
        lastBlink = millis();
        ledState = !ledState;
        actuators.setDebugLed(ledState);
        actuators.commit();
        
        String json = getApiStateJson();
        for (auto& client : wsClients) {
            client.send(json);
        }
    }

    // Lightweight GitHub check (every 5 minutes, plus once 15s after boot)
    // Never run blocking network sync while any dosing pump is running!
    static bool initialSyncDone = false;
    static unsigned long lastGitHubSync = 0;
    if (((!initialSyncDone && millis() > 15000) || (millis() - lastGitHubSync > 300000)) &&
        !dosingPumps.isAnyDosing()) {
        initialSyncDone = true;
        lastGitHubSync = millis();
        feedWdt();
        syncWithGitHub();
        feedWdt();
    }
}

