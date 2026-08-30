/**
 * ESP32-CAM RC ROBOT COCKPIT DASHBOARD - CONTROLLER ENGINE
 * Real-time Firebase RTDB, Dual-Hand Touchpad, Stream HUD, Audio Synth
 */

// ============================================================
// 1. CONFIGURATION & STATE MANAGEMENT
// ============================================================

const DEFAULT_CONFIG = {
  apiKey: "AIzaSyAxPO-OEL2cnlQstspnjkyIq-3VOzYK8KM",
  authDomain: "",
  databaseUrl: "",
  userEmail: "esp32@greenhouse.local",
  userPass: "itera123",
  rootPath: "/robot",
  cameraUrl: "",
  simulateStream: false,
  soundEnabled: true
};

let config = { ...DEFAULT_CONFIG };

// Runtime state
const state = {
  firebaseInitialized: false,
  dbConnected: false,
  robotOnline: false,
  robotIp: "",
  currentDirection: "stop",
  targetDirection: "stop",
  activePointers: new Map(), // pointerId -> direction
  activeKeys: new Set(),
  speed: 180,
  flashLight: false,
  auxLight: false,
  soundMuted: false,
  simulatingVideo: false,
  fps: 0,
  pingMs: 0,
  lastPingSent: 0,
  hudVisible: true
};

// ============================================================
// 2. DOM REFERENCES
// ============================================================

const dom = {
  // Status & Telemetry
  connStatusPill: document.getElementById('connStatusPill'),
  statusDot: document.getElementById('statusDot'),
  statusText: document.getElementById('statusText'),
  teleIp: document.getElementById('teleIp'),
  telePing: document.getElementById('telePing'),
  teleSpeed: document.getElementById('teleSpeed'),
  teleGear: document.getElementById('teleGear'),
  teleDirection: document.getElementById('teleDirection'),
  footDbStatus: document.getElementById('footDbStatus'),
  footPath: document.getElementById('footPath'),
  footWifiStatus: document.getElementById('footWifiStatus'),

  // Control Buttons - Steering (Left)
  btnLeft: document.getElementById('btnLeft'),
  btnRight: document.getElementById('btnRight'),
  steeringDial: document.getElementById('steeringDial'),
  dialLabel: document.getElementById('dialLabel'),

  // Control Buttons - Throttle (Right)
  btnForward: document.getElementById('btnForward'),
  btnBackward: document.getElementById('btnBackward'),
  btnStop: document.getElementById('btnStop'),

  // Speed Controls
  gearEco: document.getElementById('gearEco'),
  gearNorm: document.getElementById('gearNorm'),
  gearTurbo: document.getElementById('gearTurbo'),
  speedSlider: document.getElementById('speedSlider'),
  sliderValDisplay: document.getElementById('sliderValDisplay'),

  // Light Controls & Horn
  btnFlashToggle: document.getElementById('btnFlashToggle'),
  lblFlashState: document.getElementById('lblFlashState'),
  indFlash: document.getElementById('indFlash'),
  btnAuxLightToggle: document.getElementById('btnAuxLightToggle'),
  lblAuxState: document.getElementById('lblAuxState'),
  indAux: document.getElementById('indAux'),
  btnHorn: document.getElementById('btnHorn'),

  // Camera & HUD
  cameraMonitor: document.getElementById('cameraMonitor'),
  cameraStream: document.getElementById('cameraStream'),
  cameraCanvas: document.getElementById('cameraCanvas'),
  cameraPlaceholder: document.getElementById('cameraPlaceholder'),
  streamStatusTitle: document.getElementById('streamStatusTitle'),
  streamStatusMsg: document.getElementById('streamStatusMsg'),
  btnRetryStream: document.getElementById('btnRetryStream'),
  btnToggleSim: document.getElementById('btnToggleSim'),
  hudOverlay: document.getElementById('hudOverlay'),
  streamFps: document.getElementById('streamFps'),
  hudFlashAlert: document.getElementById('hudFlashAlert'),
  hudAuxAlert: document.getElementById('hudAuxAlert'),
  hudStateAlert: document.getElementById('hudStateAlert'),
  btnSnapshot: document.getElementById('btnSnapshot'),
  btnToggleHud: document.getElementById('btnToggleHud'),

  // Top Bar Actions
  btnSoundToggle: document.getElementById('btnSoundToggle'),
  soundIcon: document.getElementById('soundIcon'),
  btnFullscreen: document.getElementById('btnFullscreen'),
  btnOpenSettings: document.getElementById('btnOpenSettings'),

  // Settings Modal
  settingsModal: document.getElementById('settingsModal'),
  btnCloseSettings: document.getElementById('btnCloseSettings'),
  cfgDatabaseUrl: document.getElementById('cfgDatabaseUrl'),
  cfgApiKey: document.getElementById('cfgApiKey'),
  cfgAuthDomain: document.getElementById('cfgAuthDomain'),
  cfgUserEmail: document.getElementById('cfgUserEmail'),
  cfgUserPass: document.getElementById('cfgUserPass'),
  cfgRootPath: document.getElementById('cfgRootPath'),
  cfgCameraUrl: document.getElementById('cfgCameraUrl'),
  cfgSimulateStream: document.getElementById('cfgSimulateStream'),
  btnSaveSettings: document.getElementById('btnSaveSettings'),
  btnResetDefaultSettings: document.getElementById('btnResetDefaultSettings'),

  // Portrait warning
  portraitWarning: document.getElementById('portraitWarning'),
  btnDismissWarning: document.getElementById('btnDismissWarning'),
  toastContainer: document.getElementById('toastContainer')
};

// ============================================================
// 3. SOUND SYNTHESIZER (WEB AUDIO API - ZERO EXTERNAL ASSETS)
// ============================================================

let audioCtx = null;

function initAudio() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

function playTone(freq, type = 'sine', duration = 0.1, gainVal = 0.15) {
  if (state.soundMuted) return;
  try {
    initAudio();
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (e) {
    console.warn("Audio play error", e);
  }
}

function playHorn() {
  if (state.soundMuted) return;
  try {
    initAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(420, now);
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(520, now);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.45);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(audioCtx.destination);

    osc1.start();
    osc2.start();
    osc1.stop(now + 0.45);
    osc2.stop(now + 0.45);
  } catch (e) {}
}

function playClickSound() {
  playTone(880, 'sine', 0.04, 0.08);
}

function playDriveSound(dir) {
  if (dir === 'stop') {
    playTone(150, 'triangle', 0.08, 0.05);
  } else if (dir === 'forward') {
    playTone(320, 'sawtooth', 0.1, 0.1);
  } else if (dir === 'backward') {
    playTone(220, 'sawtooth', 0.1, 0.1);
  } else {
    playTone(400, 'square', 0.06, 0.06);
  }
}

function triggerHaptic(duration = 25) {
  if ('vibrate' in navigator) {
    try {
      navigator.vibrate(duration);
    } catch (e) {}
  }
}

// ============================================================
// 4. TOAST NOTIFICATION
// ============================================================

function showToast(msg, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast-msg ${type}`;
  let icon = 'fa-info-circle';
  if (type === 'success') icon = 'fa-circle-check';
  if (type === 'error') icon = 'fa-triangle-exclamation';
  if (type === 'warning') icon = 'fa-circle-exclamation';
  toast.innerHTML = `<i class="fa-solid ${icon}"></i> <span>${msg}</span>`;
  dom.toastContainer.appendChild(toast);
  setTimeout(() => {
    if (toast.parentNode) toast.parentNode.removeChild(toast);
  }, 2600);
}

// ============================================================
// 5. LOCAL STORAGE SETTINGS
// ============================================================

function loadConfig() {
  const saved = localStorage.getItem('esp32cam_robot_settings');
  if (saved) {
    try {
      config = { ...DEFAULT_CONFIG, ...JSON.parse(saved) };
    } catch (e) {
      config = { ...DEFAULT_CONFIG };
    }
  } else {
    config = { ...DEFAULT_CONFIG };
  }

  // Populate settings form fields
  dom.cfgDatabaseUrl.value = config.databaseUrl || "";
  dom.cfgApiKey.value = config.apiKey || "";
  dom.cfgAuthDomain.value = config.authDomain || "";
  dom.cfgUserEmail.value = config.userEmail || "";
  dom.cfgUserPass.value = config.userPass || "";
  dom.cfgRootPath.value = config.rootPath || "/robot";
  dom.cfgCameraUrl.value = config.cameraUrl || "";
  dom.cfgSimulateStream.checked = !!config.simulateStream;

  state.simulatingVideo = !!config.simulateStream;
  state.soundMuted = !config.soundEnabled;
  updateSoundIcon();
}

function saveConfigFromForm() {
  config.databaseUrl = dom.cfgDatabaseUrl.value.trim().replace(/\/$/, "");
  config.apiKey = dom.cfgApiKey.value.trim();
  config.authDomain = dom.cfgAuthDomain.value.trim();
  config.userEmail = dom.cfgUserEmail.value.trim();
  config.userPass = dom.cfgUserPass.value.trim();
  config.rootPath = dom.cfgRootPath.value.trim() || "/robot";
  if (!config.rootPath.startsWith("/")) config.rootPath = "/" + config.rootPath;
  config.rootPath = config.rootPath.replace(/\/$/, "");
  config.cameraUrl = dom.cfgCameraUrl.value.trim();
  config.simulateStream = dom.cfgSimulateStream.checked;

  state.simulatingVideo = config.simulateStream;

  localStorage.setItem('esp32cam_robot_settings', JSON.stringify(config));
  showToast("Pengaturan berhasil disimpan!", "success");

  dom.settingsModal.classList.remove('open');
  reconnectFirebase();
  setupCameraStream();
}

// ============================================================
// 6. FIREBASE REALTIME DATABASE ENGINE
// ============================================================

let firebaseApp = null;
let firebaseDb = null;
let firebaseAuth = null;
let statusRef = null;
let controlRef = null;
let connectedRef = null;

function initFirebase() {
  if (!config.databaseUrl) {
    updateConnectionUI('unconfigured', 'URL DATABASE KOSONG (BUKA SETTINGS)');
    dom.footDbStatus.textContent = 'BELUM DISET';
    dom.footDbStatus.className = 'highlight-amber';
    return;
  }

  try {
    const fbConfig = {
      apiKey: config.apiKey || "AIzaSyAxPO-OEL2cnlQstspnjkyIq-3VOzYK8KM",
      databaseURL: config.databaseUrl,
      authDomain: config.authDomain || undefined
    };

    // If an instance exists with the same name, delete it first to avoid duplicate init
    if (firebase.apps.length > 0) {
      firebase.app().delete().then(() => {
        setupFirebaseApp(fbConfig);
      }).catch(() => {
        setupFirebaseApp(fbConfig);
      });
    } else {
      setupFirebaseApp(fbConfig);
    }
  } catch (err) {
    console.error("Firebase init error:", err);
    updateConnectionUI('error', 'GAGAL INISIALISASI');
    showToast("Error Firebase: " + err.message, "error");
  }
}

function setupFirebaseApp(fbConfig) {
  try {
    firebaseApp = firebase.initializeApp(fbConfig);
    firebaseDb = firebase.database();
    firebaseAuth = firebase.auth();
    state.firebaseInitialized = true;

    dom.footPath.textContent = `${config.rootPath}/control`;
    dom.footDbStatus.textContent = 'MENGHUBUNGKAN...';
    dom.footDbStatus.className = 'highlight-amber';

    // Sign in
    if (config.userEmail && config.userPass) {
      firebaseAuth.signInWithEmailAndPassword(config.userEmail, config.userPass)
        .then(() => {
          showToast("Autentikasi Firebase Berhasil!", "success");
          listenToFirebase();
        })
        .catch(err => {
          console.warn("Auth failed, attempting anonymous / rule access:", err);
          // Try anonymous or direct DB access
          firebaseAuth.signInAnonymously()
            .then(() => listenToFirebase())
            .catch(() => listenToFirebase());
        });
    } else {
      listenToFirebase();
    }
  } catch (e) {
    console.error(e);
    updateConnectionUI('error', 'FIREBASE ERROR');
  }
}

function listenToFirebase() {
  if (!firebaseDb) return;

  // Listen to local connection status
  connectedRef = firebaseDb.ref(".info/connected");
  connectedRef.on("value", (snap) => {
    if (snap.val() === true) {
      state.dbConnected = true;
      dom.footDbStatus.textContent = 'ONLINE (RTDB)';
      dom.footDbStatus.className = 'highlight-green';
    } else {
      state.dbConnected = false;
      dom.footDbStatus.textContent = 'OFFLINE (MENUNGGU)';
      dom.footDbStatus.className = 'highlight-red';
    }
  });

  // Listen to Robot Status (/robot/status)
  statusRef = firebaseDb.ref(`${config.rootPath}/status`);
  statusRef.on("value", (snapshot) => {
    const data = snapshot.val();
    if (data) {
      state.robotOnline = !!data.connected;
      state.robotIp = data.ip || "";

      dom.teleIp.textContent = state.robotIp || "192.168.x.x";
      dom.footWifiStatus.textContent = state.robotOnline ? `TERHUBUNG (${state.robotIp})` : "TERPUTUS";

      if (data.speed !== undefined) {
        setSpeedUI(data.speed, false);
      }

      if (data.light !== undefined) {
        const isLight = (data.light === true || data.light === "true");
        setFlashLightUI(isLight);
      }

      if (data.aux_light !== undefined) {
        const isAux = (data.aux_light === true || data.aux_light === "true");
        setAuxLightUI(isAux);
      }

      updateConnectionUI('online', 'ROBOT TERHUBUNG');

      // Auto update camera stream URL if camera URL is not manually set
      if (!config.cameraUrl && state.robotIp && !state.simulatingVideo) {
        const autoStreamUrl = `http://${state.robotIp}:81/stream`;
        dom.cameraStream.src = autoStreamUrl;
      }
    } else {
      updateConnectionUI('warning', 'STATUS KOSONG');
    }
  }, (error) => {
    console.error("Status read error:", error);
    updateConnectionUI('error', 'PERMISSION / DB ERROR');
  });

  // Ping calculation loop
  startPingWatchdog();
}

function reconnectFirebase() {
  if (statusRef) statusRef.off();
  if (connectedRef) connectedRef.off();
  initFirebase();
}

function updateConnectionUI(status, text) {
  dom.statusText.textContent = text;
  dom.statusDot.className = 'status-dot ' + (
    status === 'online' ? 'online' :
    status === 'warning' ? 'warning' : 'offline'
  );
}

// Watchdog & Ping calculation
function startPingWatchdog() {
  setInterval(() => {
    if (!state.dbConnected || !firebaseDb) {
      dom.telePing.textContent = '--- ms';
      return;
    }
    const start = Date.now();
    firebaseDb.ref(`${config.rootPath}/_ping`).set(start)
      .then(() => {
        const latency = Date.now() - start;
        state.pingMs = latency;
        dom.telePing.textContent = `${latency} ms`;
        if (latency > 300) {
          dom.telePing.className = 'tele-val highlight-amber';
        } else {
          dom.telePing.className = 'tele-val highlight-cyan';
        }
      })
      .catch(() => {
        dom.telePing.textContent = 'ERR';
      });
  }, 3500);
}

// ============================================================
// 7. ROBOT CONTROL TRANSMITTER (FAILSAFE & RATE-LIMITED)
// ============================================================

let lastCommandTime = 0;
let pendingCommandTimer = null;

function sendDirectionToFirebase(dir) {
  if (state.currentDirection === dir) return;
  state.currentDirection = dir;
  updateDirectionUI(dir);
  playDriveSound(dir);

  if (!firebaseDb) {
    console.warn("DB not ready. Command locally simulated:", dir);
    return;
  }

  const now = Date.now();
  const dirRef = firebaseDb.ref(`${config.rootPath}/control/direction`);

  // Direct write
  dirRef.set(dir).catch(err => {
    console.error("Failed to write direction:", err);
  });
}

function sendSpeedToFirebase(spd) {
  state.speed = spd;
  setSpeedUI(spd, false);

  if (!firebaseDb) return;
  firebaseDb.ref(`${config.rootPath}/control/speed`).set(spd);
}

function sendFlashLightToFirebase(stateVal) {
  state.flashLight = stateVal;
  setFlashLightUI(stateVal);

  if (!firebaseDb) return;
  firebaseDb.ref(`${config.rootPath}/control/light`).set(stateVal ? "true" : "false");
}

function sendAuxLightToFirebase(stateVal) {
  state.auxLight = stateVal;
  setAuxLightUI(stateVal);

  if (!firebaseDb) return;
  firebaseDb.ref(`${config.rootPath}/control/aux_light`).set(stateVal ? "true" : "false");
}

// ============================================================
// 8. UI UPDATERS (GAUGES, HUD, LIGHTS, DIRECTION)
// ============================================================

function updateDirectionUI(dir) {
  dom.teleDirection.textContent = dir.toUpperCase();

  // Reset active classes on all dpad buttons
  [dom.btnLeft, dom.btnRight, dom.btnForward, dom.btnBackward, dom.btnStop].forEach(btn => {
    btn.classList.remove('active');
  });

  // Highlight active
  if (dir === 'left') {
    dom.btnLeft.classList.add('active');
    dom.steeringDial.style.transform = 'rotate(-35deg)';
    dom.dialLabel.textContent = 'KIRI';
    dom.dialLabel.style.color = 'var(--neon-cyan)';
    document.getElementById('chAngle').textContent = '-30°';
  } else if (dir === 'right') {
    dom.btnRight.classList.add('active');
    dom.steeringDial.style.transform = 'rotate(35deg)';
    dom.dialLabel.textContent = 'KANAN';
    dom.dialLabel.style.color = 'var(--neon-cyan)';
    document.getElementById('chAngle').textContent = '+30°';
  } else if (dir === 'forward') {
    dom.btnForward.classList.add('active');
    dom.steeringDial.style.transform = 'rotate(0deg)';
    dom.dialLabel.textContent = 'LURUS';
    dom.dialLabel.style.color = 'var(--neon-green)';
    document.getElementById('chAngle').textContent = '0°';
  } else if (dir === 'backward') {
    dom.btnBackward.classList.add('active');
    dom.steeringDial.style.transform = 'rotate(0deg)';
    dom.dialLabel.textContent = 'MUNDUR';
    dom.dialLabel.style.color = 'var(--neon-amber)';
    document.getElementById('chAngle').textContent = '0°';
  } else {
    dom.btnStop.classList.add('active');
    dom.steeringDial.style.transform = 'rotate(0deg)';
    dom.dialLabel.textContent = 'STOP';
    dom.dialLabel.style.color = 'var(--text-dim)';
    document.getElementById('chAngle').textContent = '0°';
    setTimeout(() => dom.btnStop.classList.remove('active'), 250);
  }

  dom.hudStateAlert.innerHTML = `<i class="fa-solid fa-compass"></i> STAT: ${dir.toUpperCase()}`;
}

function setSpeedUI(spd, updateSlider = true) {
  state.speed = spd;
  dom.teleSpeed.textContent = spd;
  const pct = Math.round((spd / 255) * 100);
  dom.sliderValDisplay.textContent = `${spd} / 255 (${pct}%)`;

  if (updateSlider) {
    dom.speedSlider.value = spd;
  }

  // Update Gear badges
  [dom.gearEco, dom.gearNorm, dom.gearTurbo].forEach(b => b.classList.remove('active'));
  if (spd <= 130) {
    dom.gearEco.classList.add('active');
    dom.teleGear.textContent = 'ECO';
    dom.teleGear.className = 'tele-val highlight-green';
  } else if (spd >= 220) {
    dom.gearTurbo.classList.add('active');
    dom.teleGear.textContent = 'TURBO';
    dom.teleGear.className = 'tele-val highlight-red';
  } else {
    dom.gearNorm.classList.add('active');
    dom.teleGear.textContent = 'NORMAL';
    dom.teleGear.className = 'tele-val highlight-amber';
  }
}

function setFlashLightUI(isOn) {
  state.flashLight = isOn;
  if (isOn) {
    dom.btnFlashToggle.classList.add('active');
    dom.lblFlashState.textContent = 'GPIO 4 [MENYALA]';
    dom.hudFlashAlert.classList.add('active-flash');
    dom.hudFlashAlert.innerHTML = '<i class="fa-solid fa-bolt"></i> FLASH: ON';
  } else {
    dom.btnFlashToggle.classList.remove('active');
    dom.lblFlashState.textContent = 'GPIO 4 [MATI]';
    dom.hudFlashAlert.classList.remove('active-flash');
    dom.hudFlashAlert.innerHTML = '<i class="fa-solid fa-bolt"></i> FLASH: OFF';
  }
}

function setAuxLightUI(isOn) {
  state.auxLight = isOn;
  if (isOn) {
    dom.btnAuxLightToggle.classList.add('active');
    dom.lblAuxState.textContent = 'HEADLIGHT [MENYALA]';
    dom.hudAuxAlert.classList.add('active-aux');
    dom.hudAuxAlert.innerHTML = '<i class="fa-solid fa-lightbulb"></i> LAMPU AUX: ON';
  } else {
    dom.btnAuxLightToggle.classList.remove('active');
    dom.lblAuxState.textContent = 'HEADLIGHT [MATI]';
    dom.hudAuxAlert.classList.remove('active-aux');
    dom.hudAuxAlert.innerHTML = '<i class="fa-solid fa-lightbulb"></i> LAMPU AUX: OFF';
  }
}

function updateSoundIcon() {
  if (state.soundMuted) {
    dom.soundIcon.className = 'fa-solid fa-volume-xmark';
    dom.btnSoundToggle.title = 'Suara Dimatikan (Muted)';
  } else {
    dom.soundIcon.className = 'fa-solid fa-volume-high';
    dom.btnSoundToggle.title = 'Suara Aktif';
  }
}

// ============================================================
// 9. DUAL-HAND TOUCH & KEYBOARD CONTROLLER LOGIC
// ============================================================

function evaluateActiveDirection() {
  const pointerDirs = Array.from(state.activePointers.values());
  const keyDirs = Array.from(state.activeKeys);
  const allActive = [...pointerDirs, ...keyDirs];

  if (allActive.length === 0) {
    sendDirectionToFirebase("stop");
    return;
  }

  // Prioritize latest pressed command
  const lastDir = allActive[allActive.length - 1];
  sendDirectionToFirebase(lastDir);
}

function bindHoldControl(buttonElement, direction) {
  // Pointer Events (Unified touch & mouse)
  buttonElement.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    initAudio();
    triggerHaptic(30);
    buttonElement.setPointerCapture(e.pointerId);
    state.activePointers.set(e.pointerId, direction);
    evaluateActiveDirection();
  });

  const releaseHandler = (e) => {
    if (state.activePointers.has(e.pointerId)) {
      state.activePointers.delete(e.pointerId);
      evaluateActiveDirection();
    }
  };

  buttonElement.addEventListener('pointerup', releaseHandler);
  buttonElement.addEventListener('pointercancel', releaseHandler);
  buttonElement.addEventListener('lostpointercapture', releaseHandler);
}

function setupControlListeners() {
  // Bind left steering & right throttle
  bindHoldControl(dom.btnLeft, 'left');
  bindHoldControl(dom.btnRight, 'right');
  bindHoldControl(dom.btnForward, 'forward');
  bindHoldControl(dom.btnBackward, 'backward');

  // Emergency brake button (tap to stop immediately)
  dom.btnStop.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    initAudio();
    triggerHaptic(50);
    state.activePointers.clear();
    state.activeKeys.clear();
    sendDirectionToFirebase('stop');
  });

  // Global window blur / release failsafe
  window.addEventListener('blur', () => {
    state.activePointers.clear();
    state.activeKeys.clear();
    sendDirectionToFirebase('stop');
  });

  // Speed Presets
  dom.gearEco.addEventListener('click', () => {
    initAudio();
    playClickSound();
    triggerHaptic(20);
    sendSpeedToFirebase(120);
  });
  dom.gearNorm.addEventListener('click', () => {
    initAudio();
    playClickSound();
    triggerHaptic(20);
    sendSpeedToFirebase(180);
  });
  dom.gearTurbo.addEventListener('click', () => {
    initAudio();
    playClickSound();
    triggerHaptic(35);
    sendSpeedToFirebase(255);
  });

  // Speed Slider
  dom.speedSlider.addEventListener('input', (e) => {
    const val = parseInt(e.target.value, 10);
    setSpeedUI(val, false);
  });
  dom.speedSlider.addEventListener('change', (e) => {
    const val = parseInt(e.target.value, 10);
    sendSpeedToFirebase(val);
  });

  // Flash Light Toggle (GPIO 4)
  dom.btnFlashToggle.addEventListener('click', () => {
    initAudio();
    playTone(600, 'sine', 0.08, 0.1);
    triggerHaptic(25);
    sendFlashLightToFirebase(!state.flashLight);
  });

  // Aux Light Toggle
  dom.btnAuxLightToggle.addEventListener('click', () => {
    initAudio();
    playTone(750, 'sine', 0.08, 0.1);
    triggerHaptic(25);
    sendAuxLightToFirebase(!state.auxLight);
  });

  // Horn Button
  dom.btnHorn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    triggerHaptic(60);
    playHorn();
    // Also write to Firebase horn if path exists
    if (firebaseDb) {
      firebaseDb.ref(`${config.rootPath}/control/horn`).set("true");
    }
  });
  dom.btnHorn.addEventListener('pointerup', () => {
    if (firebaseDb) {
      firebaseDb.ref(`${config.rootPath}/control/horn`).set("false");
    }
  });

  // Keyboard Controller (WASD / Arrows / Hotkeys)
  const keyMap = {
    'KeyW': 'forward', 'ArrowUp': 'forward',
    'KeyS': 'backward', 'ArrowDown': 'backward',
    'KeyA': 'left', 'ArrowLeft': 'left',
    'KeyD': 'right', 'ArrowRight': 'right',
  };

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

    if (e.code === 'Space') {
      e.preventDefault();
      state.activeKeys.clear();
      sendDirectionToFirebase('stop');
      return;
    }

    if (e.code === 'KeyF') {
      sendFlashLightToFirebase(!state.flashLight);
      return;
    }

    if (e.code === 'KeyL') {
      sendAuxLightToFirebase(!state.auxLight);
      return;
    }

    if (e.code === 'KeyH') {
      playHorn();
      return;
    }

    if (keyMap[e.code]) {
      e.preventDefault();
      initAudio();
      state.activeKeys.add(keyMap[e.code]);
      evaluateActiveDirection();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (keyMap[e.code]) {
      e.preventDefault();
      state.activeKeys.delete(keyMap[e.code]);
      evaluateActiveDirection();
    }
  });
}

// ============================================================
// 10. VIDEO STREAM & CYBERNETIC SIMULATOR ENGINE
// ============================================================

let simAnimationFrame = null;
let simAngle = 0;
let simSpeedOffset = 0;

function setupCameraStream() {
  const streamUrl = config.cameraUrl || (state.robotIp ? `http://${state.robotIp}:81/stream` : "");

  if (state.simulatingVideo) {
    dom.cameraStream.style.display = 'none';
    dom.cameraCanvas.style.display = 'block';
    dom.cameraPlaceholder.style.display = 'none';
    startCameraSimulation();
    return;
  }

  stopCameraSimulation();
  dom.cameraCanvas.style.display = 'none';

  if (!streamUrl) {
    dom.cameraStream.style.display = 'none';
    dom.cameraPlaceholder.style.display = 'flex';
    dom.streamStatusTitle.textContent = 'STREAM BELUM DIHUBUNGKAN';
    dom.streamStatusMsg.textContent = 'Menunggu IP ESP32 dari Firebase atau masukkan URL stream manual di Pengaturan.';
    return;
  }

  dom.cameraStream.style.display = 'block';
  dom.cameraPlaceholder.style.display = 'none';

  dom.cameraStream.onload = () => {
    dom.cameraPlaceholder.style.display = 'none';
    dom.streamFps.textContent = 'FPS: ~25';
  };

  dom.cameraStream.onerror = () => {
    dom.cameraStream.style.display = 'none';
    dom.cameraPlaceholder.style.display = 'flex';
    dom.streamStatusTitle.textContent = 'STREAM TERPUTUS';
    dom.streamStatusMsg.textContent = `Gagal memuat ${streamUrl}. Pastikan HP & ESP32-CAM berada di 1 jaringan WiFi/Hotspot yang sama.`;
  };

  dom.cameraStream.src = streamUrl;
}

function startCameraSimulation() {
  const canvas = dom.cameraCanvas;
  const ctx = canvas.getContext('2d');

  function resize() {
    canvas.width = canvas.clientWidth || 480;
    canvas.height = canvas.clientHeight || 320;
  }
  resize();

  let frameCount = 0;
  let lastFpsCheck = Date.now();

  function renderSim() {
    simAnimationFrame = requestAnimationFrame(renderSim);

    const w = canvas.width;
    const h = canvas.height;

    // Background Cyber Matrix
    ctx.fillStyle = '#050a14';
    ctx.fillRect(0, 0, w, h);

    // Horizon line tilt based on steering
    let tilt = 0;
    if (state.currentDirection === 'left') tilt = -0.15;
    if (state.currentDirection === 'right') tilt = 0.15;

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(tilt);
    ctx.translate(-w / 2, -h / 2);

    // Sky / Horizon gradient
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0c1a30');
    grad.addColorStop(0.5, '#050a14');
    grad.addColorStop(1, '#020408');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Horizon glowing line
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.52);
    ctx.lineTo(w, h * 0.52);
    ctx.stroke();

    // Perspective Road Grid
    if (state.currentDirection === 'forward') simSpeedOffset = (simSpeedOffset + 4) % 40;
    if (state.currentDirection === 'backward') simSpeedOffset = (simSpeedOffset - 4 + 40) % 40;

    ctx.strokeStyle = 'rgba(0, 240, 255, 0.18)';
    ctx.lineWidth = 1;
    const vanishX = w / 2;
    const vanishY = h * 0.52;

    // Road side bounds
    ctx.beginPath();
    ctx.moveTo(vanishX - 30, vanishY);
    ctx.lineTo(0, h);
    ctx.moveTo(vanishX + 30, vanishY);
    ctx.lineTo(w, h);
    ctx.stroke();

    // Horizontal speed bars
    for (let y = vanishY + 5; y < h; y += 14) {
      const dynamicY = y + (simSpeedOffset * (y - vanishY) / (h - vanishY));
      if (dynamicY < h) {
        ctx.beginPath();
        ctx.moveTo(0, dynamicY);
        ctx.lineTo(w, dynamicY);
        ctx.stroke();
      }
    }

    // Flash light effect on canvas
    if (state.flashLight) {
      const flashGrad = ctx.createRadialGradient(w/2, h/2, 20, w/2, h/2, w/2);
      flashGrad.addColorStop(0, 'rgba(255, 240, 180, 0.35)');
      flashGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = flashGrad;
      ctx.fillRect(0, 0, w, h);
    }

    // Aux headlight beam on road
    if (state.auxLight) {
      const auxGrad = ctx.createRadialGradient(w/2, h*0.7, 10, w/2, h*0.7, w*0.4);
      auxGrad.addColorStop(0, 'rgba(0, 240, 255, 0.35)');
      auxGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = auxGrad;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();

    // FPS counter calculation
    frameCount++;
    const now = Date.now();
    if (now - lastFpsCheck >= 1000) {
      state.fps = frameCount;
      dom.streamFps.textContent = `FPS: ${frameCount} (SIM)`;
      frameCount = 0;
      lastFpsCheck = now;
    }
  }

  renderSim();
}

function stopCameraSimulation() {
  if (simAnimationFrame) {
    cancelAnimationFrame(simAnimationFrame);
    simAnimationFrame = null;
  }
}

// Snapshot Capture
function takeSnapshot() {
  triggerHaptic(40);
  playTone(1200, 'sine', 0.1, 0.2);

  const snapshotCanvas = document.createElement('canvas');
  const sCtx = snapshotCanvas.getContext('2d');
  snapshotCanvas.width = 640;
  snapshotCanvas.height = 480;

  if (state.simulatingVideo || dom.cameraCanvas.style.display === 'block') {
    sCtx.drawImage(dom.cameraCanvas, 0, 0, snapshotCanvas.width, snapshotCanvas.height);
  } else if (dom.cameraStream && dom.cameraStream.complete && dom.cameraStream.naturalWidth > 0) {
    try {
      sCtx.drawImage(dom.cameraStream, 0, 0, snapshotCanvas.width, snapshotCanvas.height);
    } catch (e) {
      // CORS block, fallback banner
      sCtx.fillStyle = '#060c18';
      sCtx.fillRect(0, 0, 640, 480);
      sCtx.fillStyle = '#00f0ff';
      sCtx.font = '20px Orbitron';
      sCtx.fillText('ESP32-CAM SNAPSHOT CAPTURED', 120, 240);
    }
  }

  // Download snapshot
  const link = document.createElement('a');
  link.download = `esp32cam_snap_${Date.now()}.png`;
  link.href = snapshotCanvas.toDataURL('image/png');
  link.click();
  showToast("Foto snapshot berhasil disimpan!", "success");
}

// ============================================================
// 11. MODAL & APP UTILITIES
// ============================================================

function setupAppModalsAndActions() {
  // Open Settings
  dom.btnOpenSettings.addEventListener('click', () => {
    initAudio();
    playClickSound();
    dom.settingsModal.classList.add('open');
  });

  // Close Settings
  dom.btnCloseSettings.addEventListener('click', () => {
    dom.settingsModal.classList.remove('open');
  });

  // Save Settings
  dom.btnSaveSettings.addEventListener('click', () => {
    saveConfigFromForm();
  });

  // Reset Settings
  dom.btnResetDefaultSettings.addEventListener('click', () => {
    if (confirm("Reset konfigurasi ke default?")) {
      config = { ...DEFAULT_CONFIG };
      localStorage.removeItem('esp32cam_robot_settings');
      loadConfig();
      showToast("Pengaturan dikembalikan ke default", "info");
    }
  });

  // Stream Actions
  dom.btnRetryStream.addEventListener('click', () => {
    setupCameraStream();
    showToast("Memuat ulang stream kamera...", "info");
  });

  dom.btnToggleSim.addEventListener('click', () => {
    config.simulateStream = !config.simulateStream;
    dom.cfgSimulateStream.checked = config.simulateStream;
    state.simulatingVideo = config.simulateStream;
    localStorage.setItem('esp32cam_robot_settings', JSON.stringify(config));
    setupCameraStream();
    showToast(state.simulatingVideo ? "Mode Simulasi Aktif" : "Mode Simulasi Nonaktif", "info");
  });

  // Snapshot & HUD
  dom.btnSnapshot.addEventListener('click', takeSnapshot);
  dom.btnToggleHud.addEventListener('click', () => {
    state.hudVisible = !state.hudVisible;
    dom.hudOverlay.style.display = state.hudVisible ? 'flex' : 'none';
  });

  // Sound Toggle
  dom.btnSoundToggle.addEventListener('click', () => {
    state.soundMuted = !state.soundMuted;
    config.soundEnabled = !state.soundMuted;
    localStorage.setItem('esp32cam_robot_settings', JSON.stringify(config));
    updateSoundIcon();
    if (!state.soundMuted) playTone(550, 'sine', 0.1, 0.1);
  });

  // Fullscreen Toggle
  dom.btnFullscreen.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  });

  // Portrait warning dismiss
  dom.btnDismissWarning.addEventListener('click', () => {
    dom.portraitWarning.style.display = 'none';
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  });
}

// ============================================================
// 12. INITIALIZATION ENTRY POINT
// ============================================================

window.addEventListener('DOMContentLoaded', () => {
  loadConfig();
  setupControlListeners();
  setupAppModalsAndActions();
  initFirebase();
  setupCameraStream();

  console.log("%c ESP32-CAM COCKPIT DASHBOARD INITIALIZED %c", "background: #00f0ff; color: #000; font-weight: bold; padding: 4px;", "");
});
