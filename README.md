# ESP32-CAM RC Robot Cockpit Dashboard (Mobile Landscape)

Aplikasi Web Dashboard Real-time berbasis **Firebase Realtime Database** dan **ESP32-CAM MJPEG Video Stream** yang dirancang khusus untuk smartphone dalam orientasi landscape (posisi mendatar dengan dua jempol).

🌐 **Live Web Dashboard (Siap Buka di HP):**  
👉 **[https://zanxjav.github.io/esp32cam-rc-car/](https://zanxjav.github.io/esp32cam-rc-car/)**

---

## 📸 Tampilan Cockpit Dashboard

```
+---------------------------------------------------------------------------------------+
|  [TOP BAR]  Robot Status: ONLINE/OFFLINE  |  IP: 192.168.x.x  |  FPS: 30  | [SETTINGS] |
+---------------------------------------------------------------------------------------+
|                |                                                     |                |
|  [KIRI]        |                 [TENGAH: MONITOR]                   |  [KANAN]       |
|  KEMUDI        |  +-----------------------------------------------+  |  GAS & REM     |
|                |  |           LIVE CAMERA STREAM & HUD            |  |                |
|    ◀ KIRI      |  |         [FPS, Latency, Crosshair, Stat]       |  |     ▲ MAJU     |
|                |  +-----------------------------------------------+  |                |
|    ▶ KANAN     |                                                     |     ▼ MUNDUR   |
|                |  [ ⚡ FLASH ESP32 (GPIO 4) ] [ 💡 LAMPU TAMBAHAN ]   |                |
|  [MODE SPEED]  |  [ PWM Speed Slider: 0 - 255 (Eco / Norm / Turbo) ] |  [ 🛑 REM /    |
| (Eco/Norm/Trb) |  [ 📢 Klakson Audio ]        [ 📷 Ambil Foto ]      |    STOP EMER ] |
+---------------------------------------------------------------------------------------+
|  [BOTTOM BAR]  Firebase DB: ONLINE | Ping: 24ms | WiFi Robot: TERHUBUNG               |
+---------------------------------------------------------------------------------------+
```

---

## 🚀 Fitur Utama

1. **Orientasi Khusus Landscape (HP Cockpit)**:
   - **Tengah**: Monitor Live Video Stream ESP32-CAM dengan HUD cyber-cockpit, tombol **Flash ESP32 (GPIO 4)**, tombol **Lampu Tambahan (GPIO 2 / Aux)**, pengatur kecepatan PWM slider, gear presets (Eco, Normal, Turbo), dan klakson.
   - **Kiri**: Tombol kemudi **KIRI** dan **KANAN** dengan gauge arah dan indikator sudut.
   - **Kanan**: Tombol **MAJU**, **MUNDUR**, dan tombol **REM DARURAT (STOP)**.
2. **Aman & Fleksibel untuk Firebase**:
   - Terdapat tombol **Pengaturan (Settings / ⚙️)** untuk memasukkan URL Firebase Database, API Key, dan User Auth.
   - Tidak akan menimpa atau mengganggu project Firebase Anda yang lain. Semua pengaturan tersimpan aman di browser HP (`localStorage`).
3. **Failsafe & Dual-Hand Touch**:
   - Sentuh dan tahan untuk menggerakkan robot. Ketika jari dilepas dari layar, robot **otomatis berhenti (STOP)** sehingga tidak akan menabrak.
   - Dilengkapi **Haptic Feedback** (getaran HP saat tombol ditekan) dan **Web Audio Synthesizer** (suara mesin, klakson, dan switch).
4. **Simulator Mode**:
   - Jika hardware kamera belum dinyalakan, Anda dapat mengaktifkan **Mode Simulasi** untuk mencoba seluruh fitur kendali di layar HP.

---

## 🛠️ Skema Wiring Hardware (ESP32-CAM AI-Thinker)

| ESP32-CAM Pin | Komponen Terhubung | Keterangan |
|---|---|---|
| **GPIO 14** | Driver Motor (M1A / IN1) | Roda Kiri Maju |
| **GPIO 15** | Driver Motor (M1B / IN2) | Roda Kiri Mundur |
| **GPIO 13** | Driver Motor (M2A / IN3) | Roda Kanan Maju |
| **GPIO 12** | Driver Motor (M2B / IN4) | Roda Kanan Mundur |
| **GPIO 4**  | Onboard Flash LED (Internal) | Flash Terang ESP32-CAM |
| **GPIO 2**  | Lampu Tambahan (LED / Relay) | Headlight / Aux Lamp |
| **5V & GND** | Step-down Buck Converter / Baterai | Power supply stabil (Min. 2A) |

> [!TIP]
> Pastikan daya untuk ESP32-CAM menggunakan baterai minimal 2x 18650 (7.4V) dengan modul step-down LM2596 (disetel ke 5.0V) karena kamera dan WiFi membutuhkan arus puncak ~1A.

---

## ☁️ Panduan Konfigurasi Firebase (Project Baru)

Jika Anda ingin membuat project Firebase baru yang bersih tanpa mengganggu project lain:

1. Buka [Firebase Console](https://console.firebase.google.com/) dan buat project baru.
2. Aktifkan **Authentication**:
   - Pilih tab **Sign-in method** -> Aktifkan **Email/Password**.
   - Tambahkan User: `esp32@greenhouse.local` dengan password: `itera123` (atau sesuai keinginan Anda).
3. Buat **Realtime Database**:
   - Buat database di lokasi terdekat (misal: `asia-southeast1`).
   - Pada tab **Rules**, pastikan rule mengizinkan read/write (atau gunakan auth):
     ```json
     {
       "rules": {
         ".read": "auth != null",
         ".write": "auth != null"
       }
     }
     ```
     *(Atau untuk pengujian tanpa login: `".read": true, ".write": true`)*
4. Salin URL Realtime Database (misal: `https://robot-rc-default-rtdb.asia-southeast1.firebasedatabase.app`) dan masukkan ke:
   - File [ESP32_CAM_RC_Car.ino](file:///d:/project%20OIT%20dengan%20web%20dashboard/esp32cam%20RC%20car/ESP32_CAM_RC_Car.ino) pada `#define DATABASE_URL`.
   - Menu **Pengaturan (⚙️)** di Web Dashboard.

---

## 📱 Cara Menjalankan Web Dashboard di HP

1. **Jalankan Web Server Lokal** di Laptop / PC Anda (misal menggunakan Python / VS Code Live Server / NodeJS):
   ```bash
   # Menggunakan Python
   python -m http.server 8080
   ```
2. Hubungkan HP Anda ke Hotspot / WiFi yang sama dengan laptop.
3. Buka browser HP (Chrome / Safari) lalu akses: `http://<IP_LAPTOP>:8080` (contoh: `http://192.168.43.100:8080`).
4. Putar HP ke posisi **Landscape**.
5. Klik ikon **Pengaturan (⚙️)** di kanan atas untuk memasukkan URL Firebase Anda.
6. Siap dikendalikan dengan kedua jempol!

---

## ⌨️ Kontrol Keyboard (Opsional untuk Laptop/PC)

- **W / Panah Atas**: Maju
- **S / Panah Bawah**: Mundur
- **A / Panah Kiri**: Belok Kiri
- **D / Panah Kanan**: Belok Kanan
- **SPASI**: Rem Darurat (Stop)
- **F**: Toggle Flash ESP32
- **L**: Toggle Lampu Tambahan
- **H**: Klakson (Horn)
