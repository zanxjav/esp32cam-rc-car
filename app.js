/**
 * ESP32-CAM CONTROLLER - LIGHTWEIGHT ENGINE
 * Clean, Simple, Modern Real-time Controller
 */

// ============================================================
// 1. CONFIG & STATE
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

const state = {
  firebaseInitialized: false,
  dbConnected: false,
  robotOnline: false,
  robotIp: "",
  currentDirection: "stop",
  activePointers: new Map(),
  activeKeys: new Set(),
  speed: 180,
  flashLight: false,
  auxLight: false,
  soundMuted: false,
  simulatingVideo: false,
  hudVisible: true
};

// ============================================================
// 2. DOM REFERENCES
// ============================================================

const dom = {
  statusDot: document.getElementById('statusDot'),
  statusText: document.getElementById('statusText'),
  teleIp: document.getElementById('teleIp'),
  telePing: document.getElementById('telePing'),
  footDbStatus: document.getElementById('footDbStatus'),
  footPath: document.getElementById('footPath'),

  // Steering & Throttle
  btnLeft: document.getElementById('btnLeft'),
  btnRight: document.getElementById('btnRight'),
  dialLabel: document.getElementById('dialLabel'),
  btnForward: document.getElementById('btnForward'),
  btnBackward: document.getElementById('btnBackward'),
  btnStop: document.getElementById('btnStop'),

  // Speed
  gearEco: document.getElementById('gearEco'),
  gearNorm: document.getElementById('gearNorm'),
  gearTurbo: document.getElementById('gearTurbo'),
  speedSlider: document.getElementById('speedSlider'),
  sliderValDisplay: document.getElementById('sliderValDisplay'),

  // Lights & Horn
  btnFlashToggle: document.getElementById('btnFlashToggle'),
  lblFlashState: document.getElementById('lblFlashState'),
  btnAuxLightToggle: document.getElementById('btnAuxLightToggle'),
  lblAuxState: document.getElementById('lblAuxState'),
  btnHorn: document.getElementById('btnHorn'),

  // Camera Monitor
  cameraStream: document.getElementById('cameraStream'),
  cameraCanvas: document.getElementById('cameraCanvas'),
  cameraPlaceholder: document.getElementById('cameraPlaceholder'),
  streamStatusTitle: document.getElementById('streamStatusTitle'),
  streamStatusMsg: document.getElementById('streamStatusMsg'),
  btnRetryStream: document.getElementById('btnRetryStream'),
  btnToggleSim: document.getElementById('btnToggleSim'),
  hudOverlay: document.getElementById('hudOverlay'),
  streamFps: document.getElementById('streamFps'),
  hudStateAlert: document.getElementById('hudStateAlert'),
  btnSnapshot: document.getElementById('btnSnapshot'),
  btnToggleHud: document.getElementById('btnToggleHud'),

  // Nav & Settings
  btnSoundToggle: document.getElementById('btnSoundToggle'),
  soundIcon: document.getElementById('soundIcon'),
  btnFullscreen: document.getElementById('btnFullscreen'),
  btnOpenSettings: document.getElementById('btnOpenSettings'),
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

  // Warning & Toast
  portraitWarning: document.getElementById('portraitWarning'),
  btnDismissWarning: document.getElementById('btnDismissWarning'),
  toastContainer: document.getElementById('toastContainer')
};

// ============================================================
// 3. AUDIO & HAPTICS (CLEAN & SUBTLE)
// ============================================================

let audioCtx = null;

function initAudio() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) audioCtx = new AudioContextClass();
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}

function playBeep(freq = 600, dur = 0.06, gain = 0.08) {
  if (state.soundMuted) return;
  try {
    initAudio();
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    g.gain.setValueAtTime(gain, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
  } catch (e) {}
}

function triggerHaptic(duration = 20) {
  if ('vibrate' in navigator) {
    try { navigator.vibrate(duration); } catch (e) {}
  }
}

// ============================================================
// 4. TOAST NOTIFICATION
// ============================================================

function showToast(msg, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `clean-toast ${type}`;
  toast.textContent = msg;
  dom.toastContainer.appendChild(toast);
  setTimeout(() => {
    if (toast.parentNode) toast.parentNode.removeChild(toast);
  }, 2500);
}

// ============================================================
// 5. LOCAL STORAGE SETTINGS
// ============================================================

function loadConfig() {
  const saved = localStorage.getItem('esp32cam_robot_settings');
  if (saved) {
    try { config = { ...DEFAULT_CONFIG, ...JSON.parse(saved) }; } catch (e) { config = { ...DEFAULT_CONFIG }; }
  }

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
  config.cameraUrl = dom.cfgCameraUrl.value.trim();
  config.simulateStream = dom.cfgSimulateStream.checked;

  state.simulatingVideo = config.simulateStream;
  localStorage.setItem('esp32cam_robot_settings', JSON.stringify(config));
  showToast("Pengaturan disimpan");

  dom.settingsModal.classList.remove('open');
  reconnectFirebase();
  setupCameraStream();
}

// ============================================================
// 6. FIREBASE REALTIME DATABASE
// ============================================================

let firebaseApp = null;
let firebaseDb = null;
let firebaseAuth = null;
let statusRef = null;
let connectedRef = null;

function initFirebase() {
  if (!config.databaseUrl) {
    updateConnectionUI('warning', 'URL DB Belum Diisi');
    dom.footDbStatus.textContent = 'Belum Diatur';
    return;
  }

  try {
    const fbConfig = {
      apiKey: config.apiKey || "AIzaSyAxPO-OEL2cnlQstspnjkyIq-3VOzYK8KM",
      databaseURL: config.databaseUrl,
      authDomain: config.authDomain || undefined
    };

    if (firebase.apps.length > 0) {
      firebase.app().delete().then(() => setupFirebaseApp(fbConfig)).catch(() => setupFirebaseApp(fbConfig));
    } else {
      setupFirebaseApp(fbConfig);
    }
  } catch (err) {
    updateConnectionUI('offline', 'Error Koneksi');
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
    dom.footDbStatus.textContent = 'Menghubungkan...';

    if (config.userEmail && config.userPass) {
      firebaseAuth.signInWithEmailAndPassword(config.userEmail, config.userPass)
        .then(() => {
          showToast("Firebase Terhubung");
          listenToFirebase();
        })
        .catch(() => {
          firebaseAuth.signInAnonymously().then(() => listenToFirebase()).catch(() => listenToFirebase());
        });
    } else {
      listenToFirebase();
    }
  } catch (e) {
    updateConnectionUI('offline', 'Error Auth');
  }
}

function listenToFirebase() {
  if (!firebaseDb) return;

  connectedRef = firebaseDb.ref(".info/connected");
  connectedRef.on("value", (snap) => {
    state.dbConnected = snap.val() === true;
    dom.footDbStatus.textContent = state.dbConnected ? 'Online' : 'Offline';
  });

  statusRef = firebaseDb.ref(`${config.rootPath}/status`);
  statusRef.on("value", (snapshot) => {
    const data = snapshot.val();
    if (data) {
      state.robotOnline = !!data.connected;
      state.robotIp = data.ip || "";

      dom.teleIp.textContent = state.robotIp || "192.168.x.x";

      if (data.speed !== undefined) setSpeedUI(data.speed, false);
      if (data.light !== undefined) setFlashLightUI(data.light === true || data.light === "true");
      if (data.aux_light !== undefined) setAuxLightUI(data.aux_light === true || data.aux_light === "true");

      updateConnectionUI('online', 'Robot Terhubung');

      if (!config.cameraUrl && state.robotIp && !state.simulatingVideo) {
        dom.cameraStream.src = `http://${state.robotIp}:81/stream`;
      }
    }
  });

  // Ping calculation
  setInterval(() => {
    if (!state.dbConnected || !firebaseDb) return;
    const start = Date.now();
    firebaseDb.ref(`${config.rootPath}/_ping`).set(start).then(() => {
      dom.telePing.textContent = `${Date.now() - start} ms`;
    });
  }, 4000);
}

function reconnectFirebase() {
  if (statusRef) statusRef.off();
  if (connectedRef) connectedRef.off();
  initFirebase();
}

function updateConnectionUI(status, text) {
  dom.statusText.textContent = text;
  dom.statusDot.className = 'dot ' + status;
}

// ============================================================
// 7. CONTROLLER TRANSMITTER
// ============================================================

function sendDirectionToFirebase(dir) {
  if (state.currentDirection === dir) return;
  state.currentDirection = dir;
  updateDirectionUI(dir);
  playBeep(dir === 'stop' ? 200 : 500, 0.05, 0.05);

  if (!firebaseDb) return;
  firebaseDb.ref(`${config.rootPath}/control/direction`).set(dir).catch(() => {});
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
// 8. UI UPDATERS
// ============================================================

function updateDirectionUI(dir) {
  [dom.btnLeft, dom.btnRight, dom.btnForward, dom.btnBackward, dom.btnStop].forEach(b => b.classList.remove('active'));

  if (dir === 'left') {
    dom.btnLeft.classList.add('active');
    dom.dialLabel.textContent = 'KIRI';
  } else if (dir === 'right') {
    dom.btnRight.classList.add('active');
    dom.dialLabel.textContent = 'KANAN';
  } else if (dir === 'forward') {
    dom.btnForward.classList.add('active');
    dom.dialLabel.textContent = 'LURUS';
  } else if (dir === 'backward') {
    dom.btnBackward.classList.add('active');
    dom.dialLabel.textContent = 'MUNDUR';
  } else {
    dom.btnStop.classList.add('active');
    dom.dialLabel.textContent = 'STOP';
    setTimeout(() => dom.btnStop.classList.remove('active'), 200);
  }

  dom.hudStateAlert.textContent = dir.toUpperCase();
}

function setSpeedUI(spd, updateSlider = true) {
  state.speed = spd;
  dom.sliderValDisplay.textContent = `${spd} / 255`;
  if (updateSlider) dom.speedSlider.value = spd;

  [dom.gearEco, dom.gearNorm, dom.gearTurbo].forEach(b => b.classList.remove('active'));
  if (spd <= 130) dom.gearEco.classList.add('active');
  else if (spd >= 220) dom.gearTurbo.classList.add('active');
  else dom.gearNorm.classList.add('active');
}

function setFlashLightUI(isOn) {
  state.flashLight = isOn;
  dom.btnFlashToggle.classList.toggle('active', isOn);
  dom.lblFlashState.textContent = isOn ? 'ON' : 'OFF';
}

function setAuxLightUI(isOn) {
  state.auxLight = isOn;
  dom.btnAuxLightToggle.classList.toggle('active', isOn);
  dom.lblAuxState.textContent = isOn ? 'ON' : 'OFF';
}

function updateSoundIcon() {
  dom.soundIcon.className = state.soundMuted ? 'fa-solid fa-volume-xmark' : 'fa-solid fa-volume-high';
}

// ============================================================
// 9. MULTI-TOUCH CONTROLLER
// ============================================================

function evaluateActiveDirection() {
  const pointerDirs = Array.from(state.activePointers.values());
  const keyDirs = Array.from(state.activeKeys);
  const allActive = [...pointerDirs, ...keyDirs];

  if (allActive.length === 0) {
    sendDirectionToFirebase("stop");
    return;
  }
  sendDirectionToFirebase(allActive[allActive.length - 1]);
}

function bindHoldControl(btn, direction) {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    initAudio();
    triggerHaptic(25);
    btn.setPointerCapture(e.pointerId);
    state.activePointers.set(e.pointerId, direction);
    evaluateActiveDirection();
  });

  const releaseHandler = (e) => {
    if (state.activePointers.has(e.pointerId)) {
      state.activePointers.delete(e.pointerId);
      evaluateActiveDirection();
    }
  };

  btn.addEventListener('pointerup', releaseHandler);
  btn.addEventListener('pointercancel', releaseHandler);
  btn.addEventListener('lostpointercapture', releaseHandler);
}

function setupControls() {
  bindHoldControl(dom.btnLeft, 'left');
  bindHoldControl(dom.btnRight, 'right');
  bindHoldControl(dom.btnForward, 'forward');
  bindHoldControl(dom.btnBackward, 'backward');

  dom.btnStop.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    triggerHaptic(40);
    state.activePointers.clear();
    state.activeKeys.clear();
    sendDirectionToFirebase('stop');
  });

  window.addEventListener('blur', () => {
    state.activePointers.clear();
    state.activeKeys.clear();
    sendDirectionToFirebase('stop');
  });

  // Speed presets
  dom.gearEco.addEventListener('click', () => { triggerHaptic(15); sendSpeedToFirebase(120); });
  dom.gearNorm.addEventListener('click', () => { triggerHaptic(15); sendSpeedToFirebase(180); });
  dom.gearTurbo.addEventListener('click', () => { triggerHaptic(25); sendSpeedToFirebase(255); });

  // Speed slider
  dom.speedSlider.addEventListener('input', (e) => setSpeedUI(parseInt(e.target.value, 10), false));
  dom.speedSlider.addEventListener('change', (e) => sendSpeedToFirebase(parseInt(e.target.value, 10)));

  // Toggles
  dom.btnFlashToggle.addEventListener('click', () => {
    triggerHaptic(20);
    sendFlashLightToFirebase(!state.flashLight);
  });
  dom.btnAuxLightToggle.addEventListener('click', () => {
    triggerHaptic(20);
    sendAuxLightToFirebase(!state.auxLight);
  });

  // Horn
  dom.btnHorn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    triggerHaptic(50);
    playBeep(440, 0.2, 0.2);
    if (firebaseDb) firebaseDb.ref(`${config.rootPath}/control/horn`).set("true");
  });
  dom.btnHorn.addEventListener('pointerup', () => {
    if (firebaseDb) firebaseDb.ref(`${config.rootPath}/control/horn`).set("false");
  });

  // Keyboard hotkeys
  const keyMap = {
    'KeyW': 'forward', 'ArrowUp': 'forward',
    'KeyS': 'backward', 'ArrowDown': 'backward',
    'KeyA': 'left', 'ArrowLeft': 'left',
    'KeyD': 'right', 'ArrowRight': 'right'
  };

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.code === 'Space') {
      e.preventDefault();
      state.activeKeys.clear();
      sendDirectionToFirebase('stop');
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
// 10. STREAM & SIMULATOR
// ============================================================

let simAnim = null;
let roadOffset = 0;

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
    dom.streamStatusTitle.textContent = 'Kamera Belum Terhubung';
    dom.streamStatusMsg.textContent = 'Menunggu IP ESP32 atau aktifkan mode simulasi.';
    return;
  }

  dom.cameraStream.style.display = 'block';
  dom.cameraPlaceholder.style.display = 'none';
  dom.cameraStream.onload = () => {
    dom.cameraPlaceholder.style.display = 'none';
    dom.streamFps.textContent = 'FPS: 25';
  };
  dom.cameraStream.onerror = () => {
    dom.cameraStream.style.display = 'none';
    dom.cameraPlaceholder.style.display = 'flex';
    dom.streamStatusTitle.textContent = 'Stream Terputus';
    dom.streamStatusMsg.textContent = `Gagal memuat ${streamUrl}. Pastikan berada di 1 jaringan WiFi yang sama.`;
  };
  dom.cameraStream.src = streamUrl;
}

function startCameraSimulation() {
  const canvas = dom.cameraCanvas;
  const ctx = canvas.getContext('2d');

  function resize() {
    canvas.width = canvas.clientWidth || 400;
    canvas.height = canvas.clientHeight || 250;
  }
  resize();

  function draw() {
    simAnim = requestAnimationFrame(draw);
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, w, h);

    if (state.currentDirection === 'forward') roadOffset = (roadOffset + 3) % 20;
    if (state.currentDirection === 'backward') roadOffset = (roadOffset - 3 + 20) % 20;

    // Grid lines
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w/2, h/2);
    ctx.lineTo(0, h);
    ctx.moveTo(w/2, h/2);
    ctx.lineTo(w, h);
    ctx.stroke();

    for (let y = h/2; y < h; y += 10) {
      const dy = y + (roadOffset * (y - h/2) / (h/2));
      if (dy < h) {
        ctx.beginPath();
        ctx.moveTo(0, dy);
        ctx.lineTo(w, dy);
        ctx.stroke();
      }
    }

    dom.streamFps.textContent = 'SIMULATOR';
  }
  draw();
}

function stopCameraSimulation() {
  if (simAnim) {
    cancelAnimationFrame(simAnim);
    simAnim = null;
  }
}

// Snapshot
function takeSnapshot() {
  triggerHaptic(30);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  canvas.width = 640;
  canvas.height = 480;

  if (state.simulatingVideo) {
    ctx.drawImage(dom.cameraCanvas, 0, 0, 640, 480);
  } else if (dom.cameraStream && dom.cameraStream.naturalWidth > 0) {
    try { ctx.drawImage(dom.cameraStream, 0, 0, 640, 480); } catch (e) {}
  }

  const a = document.createElement('a');
  a.download = `snap_${Date.now()}.png`;
  a.href = canvas.toDataURL('image/png');
  a.click();
  showToast("Foto berhasil disimpan");
}

// ============================================================
// 11. MODAL & APP INIT
// ============================================================

function setupModals() {
  dom.btnOpenSettings.addEventListener('click', () => {
    initAudio();
    dom.settingsModal.classList.add('open');
  });

  dom.btnCloseSettings.addEventListener('click', () => {
    dom.settingsModal.classList.remove('open');
  });

  dom.btnSaveSettings.addEventListener('click', saveConfigFromForm);

  dom.btnResetDefaultSettings.addEventListener('click', () => {
    if (confirm("Reset ke pengaturan awal?")) {
      config = { ...DEFAULT_CONFIG };
      localStorage.removeItem('esp32cam_robot_settings');
      loadConfig();
      showToast("Pengaturan direset");
    }
  });

  dom.btnRetryStream.addEventListener('click', setupCameraStream);
  dom.btnToggleSim.addEventListener('click', () => {
    config.simulateStream = !config.simulateStream;
    dom.cfgSimulateStream.checked = config.simulateStream;
    state.simulatingVideo = config.simulateStream;
    localStorage.setItem('esp32cam_robot_settings', JSON.stringify(config));
    setupCameraStream();
  });

  dom.btnSnapshot.addEventListener('click', takeSnapshot);
  dom.btnToggleHud.addEventListener('click', () => {
    state.hudVisible = !state.hudVisible;
    dom.hudOverlay.style.display = state.hudVisible ? 'flex' : 'none';
  });

  dom.btnSoundToggle.addEventListener('click', () => {
    state.soundMuted = !state.soundMuted;
    config.soundEnabled = !state.soundMuted;
    localStorage.setItem('esp32cam_robot_settings', JSON.stringify(config));
    updateSoundIcon();
  });

  dom.btnFullscreen.addEventListener('click', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen().catch(() => {});
  });

  dom.btnDismissWarning.addEventListener('click', () => {
    dom.portraitWarning.style.display = 'none';
  });
}

window.addEventListener('DOMContentLoaded', () => {
  loadConfig();
  setupControls();
  setupModals();
  initFirebase();
  setupCameraStream();
});
