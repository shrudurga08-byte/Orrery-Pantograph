/**
 * ============================================================================
 * G1054: ORRERY PANTOGRAPH — COMPLETE PRODUCTION ARCHITECTURE
 * ============================================================================
 * Modular ES6 systems inside a clean external JavaScript module:
 *  1. AuthAndSaveSystem     - Multi-user login/register/guest + per-user saves & cloud sync
 *  2. SoundEngine           - Procedural Web Audio synthesizer (music + mechanical/tidal SFX)
 *  3. ParticleSystem        - Luminous aether sparks, tidal droplets, chalk dust, ink bursts
 *  4. PantographKinematics  - Exact scale-driven 4-bar linkage + epicycle gear solver
 *  5. LevelDefinitions      - 3 Full Chambers + Endless Chrono-Trial
 *  6. Renderer              - Multi-layered parallax observatory, brass gears, shaders, HUD
 *  7. GameController        - 60 FPS state machine, input handler, collision & scoring engine
 * ============================================================================
 */

/* --------------------------------------------------------------------------
 * 1. AUTHENTICATION, ACCOUNT VAULT & PER-USER PERSISTENT SAVE SYSTEM
 * -------------------------------------------------------------------------- */
class AuthAndSaveSystem {
  constructor() {
    this.accountsKey = 'G1054_GuildAccounts_v2';
    this.activeSessionKey = 'G1054_ActiveUser_v2';
    this.accounts = this.loadAccounts();
    this.currentUser = null;
    this.data = this.createDefaultSave();
  }

  createDefaultSave() {
    return {
      unlockedLevel: 1,
      highScores: { 1: 0, 2: 0, 3: 0, 4: 0 },
      bestTimes: { 1: null, 2: null, 3: null, 4: null },
      stars: { 1: 0, 2: 0, 3: 0, 4: 0 },
      totalGearsCollected: 0,
      gyroUses: 0,
      checkpoint: null,
      achievements: {
        first_trace: false,
        tidal_master: false,
        retrograde_dodger: false,
        gear_collector: false,
        split_lane_adept: false,
        gyro_savant: false,
        endless_voyager: false,
        grand_horologist: false
      },
      settings: {
        musicVol: 0.55,
        sfxVol: 0.75,
        muted: false,
        toggleNib: false,
        screenShake: true,
        highContrast: false
      }
    };
  }

  loadAccounts() {
    try {
      const raw = localStorage.getItem(this.accountsKey);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  saveAccounts() {
    try {
      localStorage.setItem(this.accountsKey, JSON.stringify(this.accounts));
    } catch (e) {}
  }

  hashPasskey(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }

  normalizeId(username) {
    return username.trim().toLowerCase().replace(/[^a-z0-9_@.-]/g, '_');
  }

  async registerUser(username, passkey, emblem = '🧭') {
    const cleanName = username.trim();
    if (cleanName.length < 2) return { ok: false, error: 'Callsign must be at least 2 characters.' };
    if (passkey.length < 4) return { ok: false, error: 'Guild passkey must be at least 4 characters.' };

    const id = this.normalizeId(cleanName);
    if (this.accounts[id]) {
      return { ok: false, error: 'That Horologist callsign is already registered. Choose Sign In.' };
    }

    const defaultSave = this.createDefaultSave();
    this.accounts[id] = {
      id,
      username: cleanName,
      emblem,
      passHash: this.hashPasskey(passkey),
      saveData: defaultSave
    };
    this.saveAccounts();
    return this.activateUser(id, false);
  }

  async loginUser(username, passkey) {
    const cleanName = username.trim();
    const id = this.normalizeId(cleanName);
    const acc = this.accounts[id];
    if (!acc) {
      return { ok: false, error: 'No Horologist found with that callsign. Switch to Register.' };
    }
    if (acc.passHash !== this.hashPasskey(passkey)) {
      return { ok: false, error: 'Invalid Guild Passkey. Verify your credentials.' };
    }
    return this.activateUser(id, false);
  }

  async loginGuest() {
    const guestId = 'guest_apprentice';
    if (!this.accounts[guestId]) {
      this.accounts[guestId] = {
        id: guestId,
        username: 'Guest Apprentice',
        emblem: '🔭',
        passHash: '',
        saveData: this.createDefaultSave()
      };
      this.saveAccounts();
    }
    return this.activateUser(guestId, true);
  }

  async activateUser(id, isGuest) {
    const acc = this.accounts[id];
    this.currentUser = {
      id: acc.id,
      username: acc.username,
      emblem: acc.emblem || '🧭',
      isGuest
    };

    let merged = {
      ...this.createDefaultSave(),
      ...(acc.saveData || {}),
      highScores: { ...this.createDefaultSave().highScores, ...(acc.saveData?.highScores || {}) },
      bestTimes: { ...this.createDefaultSave().bestTimes, ...(acc.saveData?.bestTimes || {}) },
      stars: { ...this.createDefaultSave().stars, ...(acc.saveData?.stars || {}) },
      achievements: { ...this.createDefaultSave().achievements, ...(acc.saveData?.achievements || {}) },
      settings: { ...this.createDefaultSave().settings, ...(acc.saveData?.settings || {}) }
    };

    if (!isGuest && window.CloudBridge && window.CloudBridge.enabled) {
      const cloudDoc = await window.CloudBridge.loadUserCloud(id);
      if (cloudDoc && cloudDoc.saveData) {
        merged.unlockedLevel = Math.max(merged.unlockedLevel, cloudDoc.saveData.unlockedLevel || 1);
        for (const k of [1, 2, 3, 4]) {
          merged.highScores[k] = Math.max(merged.highScores[k] || 0, cloudDoc.saveData.highScores?.[k] || 0);
          merged.stars[k] = Math.max(merged.stars[k] || 0, cloudDoc.saveData.stars?.[k] || 0);
        }
      }
    }

    this.data = merged;
    acc.saveData = merged;
    this.saveAccounts();

    try {
      localStorage.setItem(this.activeSessionKey, id);
    } catch (e) {}

    return { ok: true, user: this.currentUser };
  }

  tryRestoreSession() {
    try {
      const savedId = localStorage.getItem(this.activeSessionKey);
      if (savedId && this.accounts[savedId]) {
        const isGuest = savedId === 'guest_apprentice';
        return this.activateUser(savedId, isGuest);
      }
    } catch (e) {}
    return null;
  }

  signOut() {
    this.currentUser = null;
    try {
      localStorage.removeItem(this.activeSessionKey);
    } catch (e) {}
  }

  save() {
    if (!this.currentUser) return;
    const id = this.currentUser.id;
    if (this.accounts[id]) {
      this.accounts[id].saveData = this.data;
      this.saveAccounts();
    }
    if (!this.currentUser.isGuest && window.CloudBridge && window.CloudBridge.enabled) {
      window.CloudBridge.saveUserCloud(id, {
        username: this.currentUser.username,
        emblem: this.currentUser.emblem,
        saveData: this.data
      });
    }
  }

  reset() {
    this.data = this.createDefaultSave();
    this.save();
  }

  getRankTitle() {
    const totalStars = (this.data.stars[1] || 0) + (this.data.stars[2] || 0) + (this.data.stars[3] || 0);
    if (totalStars >= 8) return 'Celestial Architect';
    if (totalStars >= 5) return 'Master Orrerist';
    if (totalStars >= 2) return 'Journeyman Draughtsman';
    return 'Apprentice Horologist';
  }

  getTotalScore() {
    return (this.data.highScores[1] || 0) +
           (this.data.highScores[2] || 0) +
           (this.data.highScores[3] || 0) +
           (this.data.highScores[4] || 0);
  }

  unlockAchievement(id, onUnlockCallback) {
    if (!this.data.achievements[id]) {
      this.data.achievements[id] = true;
      this.save();
      if (onUnlockCallback) onUnlockCallback(id);
    }
  }
}

const ACHIEVEMENT_META = [
  { id: 'first_trace', title: 'Apprentice Draughtsman', desc: 'Complete Chamber I: The Tidal Drafting Room.', icon: '✒️' },
  { id: 'split_lane_adept', title: 'Bifurcated Navigator', desc: 'Complete Chamber II: Twin-Lane Retrograde Observatory.', icon: '🔭' },
  { id: 'tidal_master', title: 'Harmonic Navigator', desc: 'Finish any chamber with ≥ 90% Trace Accuracy.', icon: '🌊' },
  { id: 'retrograde_dodger', title: 'Epicycle Untouched', desc: 'Complete a chamber with 100% Pantograph Integrity.', icon: '🪐' },
  { id: 'gyro_savant', title: 'Chrono-Gyro Savant', desc: 'Activate the Gyro-Stabilizer ability to steady tidal drift.', icon: '⚡' },
  { id: 'gear_collector', title: 'Aether Antiquarian', desc: 'Recover 6 golden Aether Nodes across chambers.', icon: '⚙️' },
  { id: 'endless_voyager', title: 'Chrono-Trial Voyager', desc: 'Score over 3,500 points in Endless Chrono-Trial.', icon: '⏳' },
  { id: 'grand_horologist', title: 'Grand Celestial Architect', desc: 'Master Chamber III: Grand Celestial Astrolabe.', icon: '👑' }
];

/* --------------------------------------------------------------------------
 * 2. PROCEDURAL WEB AUDIO ENGINE (MUSIC + MECHANICAL/TIDAL SYNTHESIS)
 * -------------------------------------------------------------------------- */
class SoundEngine {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.etchGain = null;
    this.etchOsc = null;
    this.tideGain = null;
    this.initialized = false;
    this.musicTimer = 0;
    this.noteIndex = 0;
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.connect(this.masterGain);

      this.etchGain = this.ctx.createGain();
      this.etchGain.gain.value = 0;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1850;
      filter.Q.value = 6.5;

      this.etchOsc = this.ctx.createOscillator();
      this.etchOsc.type = 'sawtooth';
      this.etchOsc.frequency.value = 240;
      this.etchOsc.connect(filter);
      filter.connect(this.etchGain);
      this.etchGain.connect(this.sfxGain);
      this.etchOsc.start();

      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      const whiteNoise = this.ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;

      this.tideFilter = this.ctx.createBiquadFilter();
      this.tideFilter.type = 'lowpass';
      this.tideFilter.frequency.value = 320;

      this.tideGain = this.ctx.createGain();
      this.tideGain.gain.value = 0.02;

      whiteNoise.connect(this.tideFilter);
      this.tideFilter.connect(this.tideGain);
      this.tideGain.connect(this.sfxGain);
      whiteNoise.start();

      this.initialized = true;
      this.applyVolumes();
    } catch (e) {}
  }

  applyVolumes() {
    if (!this.initialized) return;
    const muted = this.settings.muted;
    this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.03);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVol * 0.28, this.ctx.currentTime, 0.05);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVol * 0.55, this.ctx.currentTime, 0.05);
  }

  updateContinuous(dt, isPlaying, isEtching, stylusSpeed, tideStrength) {
    if (!this.initialized || this.settings.muted) return;
    const now = this.ctx.currentTime;

    if (isPlaying && isEtching && stylusSpeed > 4) {
      const targetGain = Math.min(0.16, (stylusSpeed / 450) * 0.16);
      const targetFreq = 190 + Math.min(320, stylusSpeed * 0.65);
      this.etchGain.gain.setTargetAtTime(targetGain, now, 0.04);
      this.etchOsc.frequency.setTargetAtTime(targetFreq, now, 0.04);
    } else {
      this.etchGain.gain.setTargetAtTime(0, now, 0.04);
    }

    if (isPlaying) {
      const absTide = Math.abs(tideStrength);
      this.tideGain.gain.setTargetAtTime(0.015 + absTide * 0.055, now, 0.1);
      this.tideFilter.frequency.setTargetAtTime(220 + absTide * 460, now, 0.1);
    } else {
      this.tideGain.gain.setTargetAtTime(0.01, now, 0.1);
    }

    this.musicTimer += dt;
    const stepDuration = isPlaying ? 0.42 : 0.58;
    if (this.musicTimer >= stepDuration) {
      this.musicTimer -= stepDuration;
      this.playMusicNote(isPlaying);
    }
  }

  playMusicNote(isPlaying) {
    if (!this.initialized || this.settings.muted) return;
    const scale = [146.83, 174.61, 220.00, 261.63, 293.66, 329.63, 349.23, 440.00, 523.25, 587.33];
    const pattern = [0, 2, 4, 7, 5, 4, 2, 3, 1, 4, 6, 8, 7, 4, 2, 1];
    const idx = pattern[this.noteIndex % pattern.length];
    const freq = scale[idx] * (this.noteIndex % 8 === 0 ? 0.5 : 1);
    this.noteIndex++;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = this.noteIndex % 4 === 0 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isPlaying ? 0.14 : 0.11, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.65);

    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 0.68);
  }

  playClick(pitch = 620) {
    if (!this.initialized || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.45, now + 0.06);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playGearShift(ratio) {
    if (!this.initialized || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const base = 320 + ratio * 110;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.25, now + 0.09);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playNibToggle(down) {
    if (!this.initialized || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(down ? 520 : 380, now);
    osc.frequency.exponentialRampToValueAtTime(down ? 290 : 540, now + 0.08);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playCollectGear() {
    if (!this.initialized || this.settings.muted) return;
    const notes = [587.33, 739.99, 880.0, 1174.66];
    notes.forEach((f, i) => {
      const now = this.ctx.currentTime + i * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.26);
    });
  }

  playCollisionSpark() {
    if (!this.initialized || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.34);
    gain.gain.setValueAtTime(0.38, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  playTideReversal(isFlood) {
    if (!this.initialized || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isFlood ? 220 : 330, now);
    osc.frequency.exponentialRampToValueAtTime(isFlood ? 330 : 220, now + 0.35);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  playVictory() {
    if (!this.initialized || this.settings.muted) return;
    const chord = [293.66, 369.99, 440.00, 587.33, 739.99, 880.00];
    chord.forEach((f, idx) => {
      const now = this.ctx.currentTime + idx * 0.08;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.78);
    });
  }

  playGameOver() {
    if (!this.initialized || this.settings.muted) return;
    const notes = [293.66, 261.63, 220.00, 146.83];
    notes.forEach((f, idx) => {
      const now = this.ctx.currentTime + idx * 0.16;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.48);
    });
  }

  playGyroActivate() {
    if (!this.initialized || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.28);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.34);
  }
}

/* --------------------------------------------------------------------------
 * 3. PARTICLE & VISUAL FX SYSTEM
 * -------------------------------------------------------------------------- */
class ParticleSystem {
  constructor() {
    this.particles = [];
  }

  clear() {
    this.particles.length = 0;
  }

  spawnEtchSpark(x, y, onTarget) {
    const count = onTarget ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 25 + Math.random() * 75;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 18,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        size: onTarget ? 2.5 : 1.8,
        color: onTarget ? '#38f2ff' : '#f59e0b',
        glow: true
      });
    }
  }

  spawnCollisionBurst(x, y) {
    for (let i = 0; i < 28; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 70 + Math.random() * 220;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.45 + Math.random() * 0.4,
        maxLife: 0.85,
        size: 2 + Math.random() * 3.5,
        color: i % 2 === 0 ? '#ef4444' : '#fde047',
        glow: true
      });
    }
  }

  spawnGearBurst(x, y) {
    for (let i = 0; i < 22; i++) {
      const angle = (i / 22) * Math.PI * 2;
      const speed = 60 + Math.random() * 110;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.6 + Math.random() * 0.3,
        maxLife: 0.9,
        size: 3,
        color: '#ffd466',
        glow: true
      });
    }
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 90 * dt;
    }
  }

  draw(ctx) {
    ctx.save();
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.glow) {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/* --------------------------------------------------------------------------
 * 4. PANTOGRAPH & EPICYCLE KINEMATICS SOLVER
 * -------------------------------------------------------------------------- */
class PantographKinematics {
  constructor() {
    this.stylusNorm = { x: 0.5, y: 0.5 };
    this.scaleRatio = 3.0;
    this.minScale = 1.5;
    this.maxScale = 4.5;
    this.activeLane = 0;
    this.epicycleAngle = 0;

    this.fulcrumPos = { x: 0, y: 0 };
    this.stylusWorld = { x: 0, y: 0 };
    this.elbowA = { x: 0, y: 0 };
    this.elbowB = { x: 0, y: 0 };
    this.epicycleHub = { x: 0, y: 0 };
    this.scribeWorld = { x: 0, y: 0 };
  }

  reset(scale = 3.0) {
    this.stylusNorm = { x: 0.5, y: 0.5 };
    this.scaleRatio = scale;
    this.activeLane = 0;
    this.epicycleAngle = 0;
  }

  solve(layout, tideForceY, tideForceX, dt) {
    this.epicycleAngle += dt * (1.2 + this.scaleRatio * 0.35);

    const pad = layout.padRect;
    const wall = layout.wallRect;

    this.stylusWorld.x = pad.x + this.stylusNorm.x * pad.w;
    this.stylusWorld.y = pad.y + this.stylusNorm.y * pad.h;

    this.fulcrumPos.x = pad.x + pad.w + (wall.x - (pad.x + pad.w)) * 0.42;
    this.fulcrumPos.y = pad.y + pad.h * 0.52 + tideForceY * 14;

    const normScale = (this.scaleRatio - this.minScale) / (this.maxScale - this.minScale);
    const spanMultiplier = 0.55 + normScale * 0.72;

    let laneCenterY = wall.y + wall.h * 0.5;
    let laneHeight = wall.h * 0.84;
    if (layout.dualLane) {
      laneHeight = wall.h * 0.41;
      laneCenterY = this.activeLane === 0
        ? wall.y + wall.h * 0.27
        : wall.y + wall.h * 0.73;
    }

    const relX = (this.stylusNorm.x - 0.5) * spanMultiplier + 0.5;
    const relY = (this.stylusNorm.y - 0.5) * spanMultiplier + 0.5;

    const rawScribeX = wall.x + wall.w * 0.08 + relX * (wall.w * 0.84) + tideForceX * 22;
    const rawScribeY = (laneCenterY - laneHeight * 0.5) + relY * laneHeight + tideForceY * 26;

    this.scribeWorld.x = Math.max(wall.x + 18, Math.min(wall.x + wall.w - 18, rawScribeX));
    this.scribeWorld.y = Math.max(wall.y + 18, Math.min(wall.y + wall.h - 18, rawScribeY));

    const midX = (this.stylusWorld.x + this.scribeWorld.x) * 0.5;
    const midY = (this.stylusWorld.y + this.scribeWorld.y) * 0.5;
    const dx = this.scribeWorld.x - this.stylusWorld.x;
    const dy = this.scribeWorld.y - this.stylusWorld.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = -dy / dist;
    const ny = dx / dist;

    const linkageArch = Math.min(115, dist * 0.24) * (0.85 + normScale * 0.3);
    this.elbowA.x = this.stylusWorld.x + dx * 0.32 + nx * linkageArch * 0.7;
    this.elbowA.y = this.stylusWorld.y + dy * 0.32 + ny * linkageArch * 0.7;

    this.epicycleHub.x = midX - nx * linkageArch * 0.45;
    this.epicycleHub.y = midY - ny * linkageArch * 0.45;

    this.elbowB.x = this.stylusWorld.x + dx * 0.72 + nx * linkageArch * 0.55;
    this.elbowB.y = this.stylusWorld.y + dy * 0.72 + ny * linkageArch * 0.55;
  }
}

/* --------------------------------------------------------------------------
 * 5. LEVEL DEFINITIONS (BLUEPRINTS, TIDES, RETROGRADE ARMS, COLLECTIBLES)
 * -------------------------------------------------------------------------- */
function createLevelConfig(levelNum) {
  if (levelNum === 1) {
    const nodes = [];
    const totalPts = 72;
    for (let i = 0; i <= totalPts; i++) {
      const t = (i / totalPts) * Math.PI * 2;
      const r = 0.32 + 0.06 * Math.cos(4 * t);
      nodes.push({
        nx: 0.5 + Math.cos(t) * r,
        ny: 0.5 + Math.sin(t) * r,
        lane: 0,
        traced: false
      });
    }

    return {
      id: 1,
      tag: 'CHAMBER I',
      name: 'The Tidal Drafting Room',
      subtitle: 'Master scale-driven pantograph alignment & counter gentle Flood/Ebb currents.',
      timeLimit: 110,
      dualLane: false,
      endless: false,
      tidePeriod: 14.0,
      tideAmplitude: 0.48,
      defaultScale: 3.0,
      nodes,
      checkpoints: [
        { nx: 0.88, ny: 0.5, lane: 0, triggered: false },
        { nx: 0.12, ny: 0.5, lane: 0, triggered: false }
      ],
      gears: [
        { nx: 0.5, ny: 0.14, lane: 0, collected: false },
        { nx: 0.86, ny: 0.5, lane: 0, collected: false },
        { nx: 0.5, ny: 0.86, lane: 0, collected: false }
      ],
      retrogradeArms: [
        {
          name: 'Mercury Arm',
          pivotNx: 0.5,
          pivotNy: 0.5,
          lengthRatio: 0.42,
          baseSpeed: 0.55,
          retrogradeFreq: 0.35,
          retrogradeAmp: 0.65,
          activationDelay: 26.0,
          radius: 17,
          angle: -Math.PI * 0.75,
          isRetrograde: false
        }
      ],
      tutorialHints: [
        '1. Move your Mouse over the Brass Drafting Pad (left) and HOLD Left-Click or SPACE to lower the scribe nib.',
        '2. Follow the glowing cyan celestial ring on the giant wall. Use Q/E or Mouse Wheel to adjust Scale Ratio (1.5x–4.5x).',
        '3. Press SHIFT or R to engage the Gyro-Stabilizer, neutralizing tidal drift when currents reverse!'
      ]
    };
  } else if (levelNum === 2) {
    const nodes = [];
    const ptsUpper = 46;
    for (let i = 0; i <= ptsUpper; i++) {
      const t = (i / ptsUpper) * Math.PI * 2;
      const nx = 0.5 + Math.cos(t) * 0.36;
      const ny = 0.5 + Math.sin(t) * 0.28 + 0.08 * Math.sin(2 * t);
      nodes.push({ nx, ny, lane: 0, traced: false });
    }
    const ptsLower = 46;
    for (let i = 0; i <= ptsLower; i++) {
      const t = (i / ptsLower) * Math.PI * 2;
      const nx = 0.5 + Math.sin(t) * 0.35;
      const ny = 0.5 + Math.sin(2 * t) * 0.30;
      nodes.push({ nx, ny, lane: 1, traced: false });
    }

    return {
      id: 2,
      tag: 'CHAMBER II',
      name: 'Twin-Lane Retrograde Observatory',
      subtitle: 'Split upper/lower wall lanes, rapid tide reversals, and active retrograde arms!',
      timeLimit: 125,
      dualLane: true,
      endless: false,
      tidePeriod: 9.5,
      tideAmplitude: 0.85,
      defaultScale: 3.1,
      nodes,
      checkpoints: [
        { nx: 0.5, ny: 0.22, lane: 0, triggered: false },
        { nx: 0.5, ny: 0.5, lane: 1, triggered: false }
      ],
      gears: [
        { nx: 0.16, ny: 0.5, lane: 0, collected: false },
        { nx: 0.84, ny: 0.5, lane: 0, collected: false },
        { nx: 0.5, ny: 0.5, lane: 1, collected: false }
      ],
      retrogradeArms: [
        {
          name: 'Mercury Retrograde Arm',
          pivotNx: 0.34,
          pivotNy: 0.27,
          lengthRatio: 0.24,
          baseSpeed: 1.05,
          retrogradeFreq: 0.65,
          retrogradeAmp: 1.35,
          activationDelay: 0,
          radius: 18,
          angle: 0.4,
          isRetrograde: false
        },
        {
          name: 'Venus Retrograde Arm',
          pivotNx: 0.66,
          pivotNy: 0.73,
          lengthRatio: 0.24,
          baseSpeed: -1.15,
          retrogradeFreq: 0.72,
          retrogradeAmp: 1.45,
          activationDelay: 0,
          radius: 19,
          angle: 2.5,
          isRetrograde: false
        }
      ],
      tutorialHints: [
        'SPLIT-LANE OBSERVATORY: Press TAB or F (or click the Wall Lane) to switch between Upper & Lower Blueprints!',
        'RETROGRADE WARNING: Planetary arms periodically reverse direction—lift your nib (release Space/Click) to avoid impact!'
      ]
    };
  } else if (levelNum === 3) {
    const nodes = [];
    for (let i = 0; i <= 54; i++) {
      const t = (i / 54) * Math.PI * 2;
      const r = 0.38 + 0.04 * Math.sin(6 * t);
      nodes.push({ nx: 0.5 + Math.cos(t) * r, ny: 0.5 + Math.sin(t) * r, lane: 0, traced: false });
    }
    for (let i = 0; i <= 42; i++) {
      const t = (i / 42) * Math.PI * 2;
      const r = 0.16 + 0.04 * Math.cos(5 * t);
      nodes.push({ nx: 0.5 + Math.cos(t) * r, ny: 0.5 + Math.sin(t) * r, lane: 0, traced: false });
    }

    return {
      id: 3,
      tag: 'CHAMBER III',
      name: 'Grand Celestial Astrolabe',
      subtitle: 'Triple-scale concentric constellation under extreme tidal surges & Saturn retrograde sweeps.',
      timeLimit: 135,
      dualLane: false,
      endless: false,
      tidePeriod: 8.2,
      tideAmplitude: 1.05,
      defaultScale: 3.3,
      nodes,
      checkpoints: [
        { nx: 0.5, ny: 0.12, lane: 0, triggered: false },
        { nx: 0.5, ny: 0.34, lane: 0, triggered: false }
      ],
      gears: [
        { nx: 0.12, ny: 0.5, lane: 0, collected: false },
        { nx: 0.88, ny: 0.5, lane: 0, collected: false },
        { nx: 0.5, ny: 0.66, lane: 0, collected: false }
      ],
      retrogradeArms: [
        {
          name: 'Mars Retrograde Arm',
          pivotNx: 0.5,
          pivotNy: 0.5,
          lengthRatio: 0.43,
          baseSpeed: 0.92,
          retrogradeFreq: 0.55,
          retrogradeAmp: 1.25,
          activationDelay: 0,
          radius: 18,
          angle: 0,
          isRetrograde: false
        },
        {
          name: 'Saturn Counter-Arm',
          pivotNx: 0.5,
          pivotNy: 0.5,
          lengthRatio: 0.25,
          baseSpeed: -1.35,
          retrogradeFreq: 0.8,
          retrogradeAmp: 1.6,
          activationDelay: 0,
          radius: 16,
          angle: Math.PI,
          isRetrograde: false
        }
      ],
      tutorialHints: [
        'GRAND ASTROLABE: Use Q and E to shift Scale Ratio between the outer celestial ring and inner star core!',
        'Use SHIFT / R (Gyro-Stabilizer) during peak tidal surges to lock your stylus on target.'
      ]
    };
  } else {
    const nodes = generateProceduralConstellation(1);
    return {
      id: 4,
      tag: 'CHRONO-TRIAL',
      name: 'Endless Aether Observatory',
      subtitle: 'Survive infinite procedurally generated blueprints as tidal currents intensify!',
      timeLimit: 75,
      dualLane: false,
      endless: true,
      wave: 1,
      tidePeriod: 10.0,
      tideAmplitude: 0.68,
      defaultScale: 3.0,
      nodes,
      checkpoints: [],
      gears: [
        { nx: 0.25, ny: 0.25, lane: 0, collected: false },
        { nx: 0.75, ny: 0.75, lane: 0, collected: false },
        { nx: 0.5, ny: 0.15, lane: 0, collected: false }
      ],
      retrogradeArms: [
        {
          name: 'Chronos Arm',
          pivotNx: 0.5,
          pivotNy: 0.5,
          lengthRatio: 0.40,
          baseSpeed: 0.85,
          retrogradeFreq: 0.5,
          retrogradeAmp: 1.1,
          activationDelay: 4.0,
          radius: 17,
          angle: 0.5,
          isRetrograde: false
        }
      ],
      tutorialHints: [
        'ENDLESS CHRONO-TRIAL: Completing each constellation adds +28s to your Chronometer and escalates tidal velocity!'
      ]
    };
  }
}

function generateProceduralConstellation(wave) {
  const nodes = [];
  const pts = 60;
  const petals = 2 + (wave % 5);
  const amp = 0.06 + (wave % 3) * 0.025;
  for (let i = 0; i <= pts; i++) {
    const t = (i / pts) * Math.PI * 2;
    const r = 0.30 + amp * Math.cos(petals * t + wave);
    nodes.push({
      nx: 0.5 + Math.cos(t) * r,
      ny: 0.5 + Math.sin(t) * r,
      lane: 0,
      traced: false
    });
  }
  return nodes;
}

/* --------------------------------------------------------------------------
 * 6. HIGH-CRAFT 2D RENDERER (OBSERVATORY, GEARS, TIDES, BLUEPRINTS, LINKAGES)
 * -------------------------------------------------------------------------- */
class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.stars = this.generateStarfield(130);
    this.bgGears = this.generateBackgroundGears();
  }

  generateStarfield(count) {
    const arr = [];
    for (let i = 0; i < count; i++) {
      arr.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.6 + Math.random() * 1.7,
        phase: Math.random() * Math.PI * 2,
        speed: 0.8 + Math.random() * 2.0
      });
    }
    return arr;
  }

  generateBackgroundGears() {
    return [
      { rx: 0.12, ry: 0.22, r: 78, teeth: 18, speed: 0.14, color: 'rgba(200, 150, 62, 0.08)' },
      { rx: 0.24, ry: 0.16, r: 46, teeth: 12, speed: -0.24, color: 'rgba(184, 98, 56, 0.09)' },
      { rx: 0.88, ry: 0.18, r: 95, teeth: 22, speed: -0.10, color: 'rgba(200, 150, 62, 0.07)' },
      { rx: 0.52, ry: 0.85, r: 120, teeth: 26, speed: 0.08, color: 'rgba(56, 242, 255, 0.04)' }
    ];
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  getLayout(dualLane = false) {
    const topMargin = 78;
    const bottomMargin = 54;
    const usableH = Math.max(300, this.height - topMargin - bottomMargin);
    const isNarrow = this.width < 780;

    if (isNarrow) {
      const padH = usableH * 0.30;
      const wallH = usableH * 0.64;
      return {
        dualLane,
        padRect: { x: 20, y: topMargin + wallH + 14, w: this.width - 40, h: padH },
        wallRect: { x: 20, y: topMargin + 6, w: this.width - 40, h: wallH }
      };
    }

    const padW = Math.min(290, Math.max(200, this.width * 0.23));
    const padH = Math.min(310, usableH * 0.56);
    const padX = Math.max(24, this.width * 0.035);
    const padY = topMargin + (usableH - padH) * 0.54;

    const wallX = padX + padW + Math.max(46, this.width * 0.065);
    const wallW = Math.max(300, this.width - wallX - Math.max(24, this.width * 0.035));
    const wallY = topMargin + 10;
    const wallH = usableH - 18;

    return {
      dualLane,
      padRect: { x: padX, y: padY, w: padW, h: padH },
      wallRect: { x: wallX, y: wallY, w: wallW, h: wallH }
    };
  }

  drawGear(ctx, x, y, radius, teeth, angle, fillStyle, strokeStyle, innerRing = true) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    const outerR = radius;
    const innerR = radius * 0.84;
    const step = (Math.PI * 2) / teeth;

    ctx.beginPath();
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.22;
      const a2 = a0 + step * 0.52;
      const a3 = a0 + step * 0.74;
      if (i === 0) ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      else ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
    }
    ctx.closePath();

    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    if (innerRing) {
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.56, 0, Math.PI * 2);
      ctx.strokeStyle = strokeStyle || 'rgba(243, 210, 132, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();

      for (let s = 0; s < 4; s++) {
        const sa = (s * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(sa) * radius * 0.18, Math.sin(sa) * radius * 0.18);
        ctx.lineTo(Math.cos(sa) * radius * 0.56, Math.sin(sa) * radius * 0.56);
        ctx.stroke();
      }
    }

    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = '#0b0f18';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  render(state) {
    const { ctx, width, height } = this;
    const { time, level, kinematics, layout, tideVal, tidePhaseName, isEtching, particles, playerTrail, hintText, gyroActive, highContrast, shakeOffset } = state;

    ctx.save();
    if (shakeOffset && (shakeOffset.x !== 0 || shakeOffset.y !== 0)) {
      ctx.translate(shakeOffset.x, shakeOffset.y);
    }

    ctx.clearRect(-20, -20, width + 40, height + 40);

    const bgGrad = ctx.createRadialGradient(width * 0.65, height * 0.45, 40, width * 0.5, height * 0.5, width * 0.85);
    bgGrad.addColorStop(0, '#131c2e');
    bgGrad.addColorStop(0.55, '#0b101b');
    bgGrad.addColorStop(1, '#06080d');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    for (const s of this.stars) {
      const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * s.speed + s.phase));
      ctx.fillStyle = `rgba(226, 238, 255, ${twinkle * 0.7})`;
      ctx.beginPath();
      ctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const g of this.bgGears) {
      this.drawGear(ctx, g.rx * width, g.ry * height, g.r, g.teeth, time * g.speed, g.color, 'rgba(200, 150, 62, 0.12)');
    }

    this.drawTidalReservoir(ctx, width, height, time, tideVal, tidePhaseName);

    if (!level || !layout) {
      ctx.restore();
      return;
    }

    this.drawObservatoryWall(ctx, layout.wallRect, level, kinematics, time, playerTrail, highContrast);
    this.drawRetrogradeArms(ctx, layout.wallRect, level.retrogradeArms, time);
    this.drawDraftingPad(ctx, layout.padRect, level, kinematics, isEtching, time);
    this.drawPantographLinkage(ctx, kinematics, isEtching, time, gyroActive);
    particles.draw(ctx);

    if (hintText) {
      this.drawGuidanceOverlay(ctx, layout.wallRect, hintText);
    }
    ctx.restore();
  }

  drawObservatoryWall(ctx, wall, level, kinematics, time, playerTrail, highContrast = false) {
    ctx.save();

    ctx.fillStyle = highContrast ? 'rgba(5, 8, 15, 0.97)' : 'rgba(10, 15, 25, 0.92)';
    ctx.strokeStyle = '#c8963e';
    ctx.lineWidth = 3;
    this.roundRect(ctx, wall.x, wall.y, wall.w, wall.h, 16);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    this.roundRect(ctx, wall.x + 4, wall.y + 4, wall.w - 8, wall.h - 8, 13);
    ctx.clip();

    ctx.strokeStyle = 'rgba(56, 242, 255, 0.06)';
    ctx.lineWidth = 1;
    const gridStep = 36;
    for (let gx = wall.x; gx < wall.x + wall.w; gx += gridStep) {
      ctx.beginPath();
      ctx.moveTo(gx, wall.y);
      ctx.lineTo(gx, wall.y + wall.h);
      ctx.stroke();
    }
    for (let gy = wall.y; gy < wall.y + wall.h; gy += gridStep) {
      ctx.beginPath();
      ctx.moveTo(wall.x, gy);
      ctx.lineTo(wall.x + wall.w, gy);
      ctx.stroke();
    }

    if (level.dualLane) {
      const midY = wall.y + wall.h * 0.5;
      ctx.strokeStyle = 'rgba(200, 150, 62, 0.45)';
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wall.x + 12, midY);
      ctx.lineTo(wall.x + wall.w - 12, midY);
      ctx.stroke();
      ctx.setLineDash([]);

      const activeY = kinematics.activeLane === 0 ? wall.y + 6 : midY + 4;
      const activeH = wall.h * 0.5 - 10;
      ctx.fillStyle = 'rgba(56, 242, 255, 0.045)';
      ctx.fillRect(wall.x + 6, activeY, wall.w - 12, activeH);

      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = kinematics.activeLane === 0 ? '#38f2ff' : 'rgba(148, 163, 184, 0.6)';
      ctx.fillText('▲ UPPER CELESTIAL LANE' + (kinematics.activeLane === 0 ? ' [ACTIVE]' : ''), wall.x + 16, wall.y + 22);

      ctx.fillStyle = kinematics.activeLane === 1 ? '#38f2ff' : 'rgba(148, 163, 184, 0.6)';
      ctx.fillText('▼ LOWER CELESTIAL LANE' + (kinematics.activeLane === 1 ? ' [ACTIVE]' : ''), wall.x + 16, midY + 20);
    }

    const projectPoint = (nx, ny, lane) => {
      if (!level.dualLane) {
        return {
          x: wall.x + wall.w * 0.08 + nx * (wall.w * 0.84),
          y: wall.y + wall.h * 0.08 + ny * (wall.h * 0.84)
        };
      } else {
        const laneH = wall.h * 0.41;
        const laneCenterY = lane === 0 ? wall.y + wall.h * 0.27 : wall.y + wall.h * 0.73;
        return {
          x: wall.x + wall.w * 0.08 + nx * (wall.w * 0.84),
          y: (laneCenterY - laneH * 0.5) + ny * laneH
        };
      }
    };

    for (let laneIdx = 0; laneIdx <= (level.dualLane ? 1 : 0); laneIdx++) {
      const laneNodes = level.nodes.filter(n => n.lane === laneIdx);
      if (laneNodes.length === 0) continue;

      ctx.beginPath();
      laneNodes.forEach((n, idx) => {
        const pt = projectPoint(n.nx, n.ny, n.lane);
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.strokeStyle = highContrast ? 'rgba(56, 242, 255, 0.34)' : 'rgba(56, 242, 255, 0.16)';
      ctx.lineWidth = highContrast ? 22 : 18;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();

      ctx.strokeStyle = highContrast ? '#7dd3fc' : 'rgba(125, 211, 252, 0.55)';
      ctx.lineWidth = highContrast ? 2.6 : 2;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);

      for (let i = 0; i < laneNodes.length; i++) {
        const n = laneNodes[i];
        const pt = projectPoint(n.nx, n.ny, n.lane);
        if (n.traced) {
          ctx.fillStyle = '#ffd466';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 4.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (i % 3 === 0) {
          ctx.fillStyle = 'rgba(56, 242, 255, 0.55)';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    if (level.checkpoints) {
      for (const cp of level.checkpoints) {
        const cpp = projectPoint(cp.nx, cp.ny, cp.lane);
        ctx.save();
        ctx.strokeStyle = cp.triggered ? '#10b981' : '#c084fc';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cpp.x, cpp.y, 13, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = cp.triggered ? 'rgba(16, 185, 129, 0.25)' : 'rgba(192, 132, 252, 0.15)';
        ctx.fill();
        ctx.restore();
      }
    }

    if (playerTrail.length > 1) {
      ctx.save();
      ctx.shadowColor = '#ffd466';
      ctx.shadowBlur = 12;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < playerTrail.length; i++) {
        const p0 = playerTrail[i - 1];
        const p1 = playerTrail[i];
        if (!p1.connected) continue;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.strokeStyle = p1.accurate ? '#ffe28a' : '#fb923c';
        ctx.lineWidth = p1.accurate ? 4.5 : 3;
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const g of level.gears) {
      if (g.collected) continue;
      const gp = projectPoint(g.nx, g.ny, g.lane);
      const pulse = 1 + 0.12 * Math.sin(time * 5);
      ctx.save();
      ctx.shadowColor = '#ffd466';
      ctx.shadowBlur = 16;
      this.drawGear(ctx, gp.x, gp.y, 14 * pulse, 10, time * 2.2, '#f59e0b', '#fffbeb', false);
      ctx.restore();
    }

    ctx.restore();

    const corners = [
      [wall.x + 10, wall.y + 10],
      [wall.x + wall.w - 10, wall.y + 10],
      [wall.x + 10, wall.y + wall.h - 10],
      [wall.x + wall.w - 10, wall.y + wall.h - 10]
    ];
    for (const [cx, cy] of corners) {
      ctx.fillStyle = '#f3d284';
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  drawRetrogradeArms(ctx, wall, arms, time) {
    for (const arm of arms) {
      const px = wall.x + wall.w * 0.08 + arm.pivotNx * (wall.w * 0.84);
      const py = wall.y + wall.h * 0.08 + arm.pivotNy * (wall.h * 0.84);
      const armLen = Math.min(wall.w, wall.h) * arm.lengthRatio;
      const tipX = px + Math.cos(arm.angle) * armLen;
      const tipY = py + Math.sin(arm.angle) * armLen;

      arm.worldPivot = { x: px, y: py };
      arm.worldTip = { x: tipX, y: tipY };

      ctx.save();
      ctx.strokeStyle = arm.active
        ? (arm.isRetrograde ? 'rgba(239, 68, 68, 0.25)' : 'rgba(245, 158, 11, 0.16)')
        : 'rgba(148, 163, 184, 0.12)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(px, py, armLen, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      this.drawGear(ctx, px, py, 20, 12, arm.angle * 1.5, '#78350f', '#f3d284');

      ctx.strokeStyle = arm.active
        ? (arm.isRetrograde ? '#ef4444' : '#d97706')
        : '#64748b';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(tipX, tipY, arm.radius, 0, Math.PI * 2);
      const orbGrad = ctx.createRadialGradient(tipX - 4, tipY - 4, 2, tipX, tipY, arm.radius);
      if (!arm.active) {
        orbGrad.addColorStop(0, '#cbd5e1');
        orbGrad.addColorStop(1, '#475569');
      } else if (arm.isRetrograde) {
        orbGrad.addColorStop(0, '#fca5a5');
        orbGrad.addColorStop(0.6, '#ef4444');
        orbGrad.addColorStop(1, '#7f1d1d');
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 18;
      } else {
        orbGrad.addColorStop(0, '#fef08a');
        orbGrad.addColorStop(0.6, '#d97706');
        orbGrad.addColorStop(1, '#78350f');
      }
      ctx.fillStyle = orbGrad;
      ctx.fill();
      ctx.strokeStyle = '#fffbeb';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.fillStyle = !arm.active ? '#94a3b8' : (arm.isRetrograde ? '#fca5a5' : '#fde68a');
      const statusStr = !arm.active
        ? `ARM PARKED (${Math.ceil(arm.remainingDelay)}s)`
        : (arm.isRetrograde ? '↺ RETROGRADE!' : '↻ ORBITING');
      ctx.fillText(statusStr, px - 36, py - 26);

      ctx.restore();
    }
  }

  drawDraftingPad(ctx, pad, level, kinematics, isEtching, time) {
    ctx.save();

    const housingGrad = ctx.createLinearGradient(pad.x, pad.y, pad.x + pad.w, pad.y + pad.h);
    housingGrad.addColorStop(0, '#3b280c');
    housingGrad.addColorStop(0.5, '#1f1608');
    housingGrad.addColorStop(1, '#2e1f0a');
    ctx.fillStyle = housingGrad;
    ctx.strokeStyle = '#e5b75b';
    ctx.lineWidth = 3;
    this.roundRect(ctx, pad.x - 8, pad.y - 8, pad.w + 16, pad.h + 16, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#09121e';
    this.roundRect(ctx, pad.x, pad.y, pad.w, pad.h, 10);
    ctx.fill();

    const activeNodes = level.nodes.filter(n => n.lane === kinematics.activeLane);
    if (activeNodes.length > 0) {
      ctx.beginPath();
      activeNodes.forEach((n, i) => {
        const mx = pad.x + n.nx * pad.w;
        const my = pad.y + n.ny * pad.h;
        if (i === 0) ctx.moveTo(mx, my);
        else ctx.lineTo(mx, my);
      });
      ctx.strokeStyle = 'rgba(56, 242, 255, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#f3d284';
    ctx.fillText('MASTER DRAFTING TABLE', pad.x + 10, pad.y - 14);

    ctx.strokeStyle = 'rgba(243, 210, 132, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.x + pad.w * 0.5, pad.y + 8);
    ctx.lineTo(pad.x + pad.w * 0.5, pad.y + pad.h - 8);
    ctx.moveTo(pad.x + 8, pad.y + pad.h * 0.5);
    ctx.lineTo(pad.x + pad.w - 8, pad.y + pad.h * 0.5);
    ctx.stroke();

    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.fillStyle = isEtching ? '#38f2ff' : '#94a3b8';
    ctx.fillText(
      `SCALE ${kinematics.scaleRatio.toFixed(2)}x • ${isEtching ? 'NIB ENGAGED' : 'NIB RAISED'}`,
      pad.x + 10,
      pad.y + pad.h - 10
    );

    ctx.restore();
  }

  drawTidalReservoir(ctx, width, height, time, tideVal, tidePhaseName) {
    ctx.save();
    const baseH = 44 + tideVal * 18;
    const topY = height - baseH;
    const isFlood = tideVal >= 0;

    const grad = ctx.createLinearGradient(0, topY, 0, height);
    if (isFlood) {
      grad.addColorStop(0, 'rgba(16, 185, 129, 0.26)');
      grad.addColorStop(1, 'rgba(6, 78, 59, 0.55)');
    } else {
      grad.addColorStop(0, 'rgba(59, 130, 246, 0.26)');
      grad.addColorStop(1, 'rgba(30, 58, 138, 0.55)');
    }

    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 24) {
      const waveY = topY + Math.sin(x * 0.015 + time * (isFlood ? 3.2 : -3.2)) * 5;
      ctx.lineTo(x, waveY);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = isFlood ? 'rgba(52, 211, 153, 0.55)' : 'rgba(96, 165, 250, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  drawPantographLinkage(ctx, kin, isEtching, time, gyroActive = false) {
    ctx.save();

    const drawBrassRod = (p1, p2, width) => {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.lineWidth = width + 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y + 4);
      ctx.lineTo(p2.x, p2.y + 4);
      ctx.stroke();

      const grad = ctx.createLinearGradient(p1.x, p1.y, p2.x, p2.y);
      grad.addColorStop(0, gyroActive ? '#7e22ce' : '#9c6b21');
      grad.addColorStop(0.5, gyroActive ? '#e9d5ff' : '#f7df9b');
      grad.addColorStop(1, gyroActive ? '#38f2ff' : '#b86238');
      ctx.strokeStyle = grad;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    };

    drawBrassRod(kin.fulcrumPos, kin.elbowA, 7);
    drawBrassRod(kin.stylusWorld, kin.elbowA, 6);
    drawBrassRod(kin.elbowA, kin.elbowB, 7);
    drawBrassRod(kin.fulcrumPos, kin.epicycleHub, 6);
    drawBrassRod(kin.epicycleHub, kin.elbowB, 6);
    drawBrassRod(kin.elbowB, kin.scribeWorld, 7);

    this.drawGear(ctx, kin.epicycleHub.x, kin.epicycleHub.y, 22, 14, kin.epicycleAngle, gyroActive ? '#581c87' : '#78350f', gyroActive ? '#c084fc' : '#f3d284');
    this.drawGear(ctx, kin.fulcrumPos.x, kin.fulcrumPos.y, 18, 12, -kin.epicycleAngle * 0.7, '#451a03', '#e5b75b');

    for (const j of [kin.elbowA, kin.elbowB]) {
      ctx.fillStyle = '#f3d284';
      ctx.beginPath();
      ctx.arc(j.x, j.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(kin.stylusWorld.x, kin.stylusWorld.y, isEtching ? 11 : 13, 0, Math.PI * 2);
    ctx.fillStyle = isEtching ? 'rgba(56, 242, 255, 0.25)' : 'rgba(243, 210, 132, 0.2)';
    ctx.fill();
    ctx.strokeStyle = isEtching ? '#38f2ff' : '#f3d284';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(kin.stylusWorld.x, kin.stylusWorld.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();

    const sx = kin.scribeWorld.x;
    const sy = kin.scribeWorld.y;
    const pulse = 1 + 0.15 * Math.sin(time * 8);

    if (gyroActive) {
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, 22 * pulse, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (isEtching) {
      ctx.shadowColor = '#38f2ff';
      ctx.shadowBlur = 22;
      ctx.strokeStyle = '#38f2ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 14 * pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(243, 210, 132, 0.85)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(243, 210, 132, 0.6)';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  drawGuidanceOverlay(ctx, wall, text) {
    ctx.save();
    const boxW = Math.min(wall.w - 32, 620);
    const boxH = 38;
    const bx = wall.x + (wall.w - boxW) * 0.5;
    const by = wall.y + wall.h - boxH - 12;

    ctx.fillStyle = 'rgba(9, 13, 22, 0.88)';
    ctx.strokeStyle = 'rgba(56, 242, 255, 0.45)';
    ctx.lineWidth = 1.5;
    this.roundRect(ctx, bx, by, boxW, boxH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.font = '500 12px "Inter", sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'center';
    ctx.fillText(text, bx + boxW * 0.5, by + 23);
    ctx.restore();
  }

  roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}

/* --------------------------------------------------------------------------
 * 7. MAIN GAME CONTROLLER & STATE MACHINE
 * -------------------------------------------------------------------------- */
class GameController {
  constructor() {
    this.saveSys = new AuthAndSaveSystem();
    this.sound = new SoundEngine(this.saveSys.data.settings);
    this.particles = new ParticleSystem();
    this.kinematics = new PantographKinematics();
    this.renderer = new Renderer(document.getElementById('gameCanvas'));

    this.state = 'AUTH';
    this.authMode = 'LOGIN';
    this.selectedEmblem = '🧭';
    this.currentLevelNum = 1;
    this.level = null;
    this.layout = null;

    this.elapsed = 0;
    this.timeRemaining = 110;
    this.integrity = 100;
    this.score = 0;
    this.gearsCollected = 0;
    this.totalStrokes = 0;
    this.accurateStrokes = 0;
    this.invulnTimer = 0;

    this.gyroCharge = 100;
    this.gyroTimer = 0;
    this.shakeTimer = 0;

    this.tideVal = 0;
    this.prevTideSign = 1;
    this.tidePhaseName = 'FLOOD';
    this.tideReversalCountdown = 7.0;

    this.isEtching = false;
    this.keys = {};
    this.pointerDown = false;
    this.lastScribePos = { x: 0, y: 0 };
    this.playerTrail = [];
    this.lastTimestamp = 0;

    this.bindDOM();
    this.handleResize();

    const restored = this.saveSys.tryRestoreSession();
    if (restored) {
      this.onAuthenticated(restored);
    } else {
      this.showModal('modal-auth');
    }

    requestAnimationFrame((ts) => this.loop(ts));
  }

  bindDOM() {
    window.addEventListener('resize', () => this.handleResize());

    const tabLogin = document.getElementById('tab-login');
    const tabRegister = document.getElementById('tab-register');
    const emblemRow = document.getElementById('register-emblem-row');
    const submitBtn = document.getElementById('btn-auth-submit');
    const authErr = document.getElementById('auth-error');

    tabLogin.onclick = () => {
      this.sound.init();
      this.sound.playClick(540);
      this.authMode = 'LOGIN';
      tabLogin.classList.add('active');
      tabRegister.classList.remove('active');
      emblemRow.style.display = 'none';
      submitBtn.textContent = '🔑 Unlock Observatory Vault';
      authErr.textContent = '';
    };

    tabRegister.onclick = () => {
      this.sound.init();
      this.sound.playClick(640);
      this.authMode = 'REGISTER';
      tabRegister.classList.add('active');
      tabLogin.classList.remove('active');
      emblemRow.style.display = 'block';
      submitBtn.textContent = '✒ Enlist in Horology Guild';
      authErr.textContent = '';
    };

    document.querySelectorAll('.emblem-opt').forEach(btn => {
      btn.onclick = () => {
        document.querySelectorAll('.emblem-opt').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        this.selectedEmblem = btn.dataset.emblem;
        this.sound.playClick(700);
      };
    });

    document.getElementById('auth-form').onsubmit = async (e) => {
      e.preventDefault();
      this.sound.init();
      const userVal = document.getElementById('auth-username').value;
      const passVal = document.getElementById('auth-password').value;
      authErr.textContent = '';

      const res = this.authMode === 'REGISTER'
        ? await this.saveSys.registerUser(userVal, passVal, this.selectedEmblem)
        : await this.saveSys.loginUser(userVal, passVal);

      if (!res.ok) {
        authErr.textContent = res.error;
        this.sound.playClick(240);
        return;
      }
      this.sound.playVictory();
      this.onAuthenticated(res);
    };

    document.getElementById('btn-auth-guest').onclick = async () => {
      this.sound.init();
      this.sound.playClick(580);
      const res = await this.saveSys.loginGuest();
      this.onAuthenticated(res);
    };

    document.getElementById('btn-menu-switch-account').onclick = () => {
      this.sound.playClick(460);
      this.saveSys.signOut();
      this.state = 'AUTH';
      document.getElementById('auth-password').value = '';
      document.getElementById('auth-error').textContent = '';
      this.showModal('modal-auth');
    };

    const canvas = this.renderer.canvas;
    const updateStylusFromPointer = (clientX, clientY) => {
      if (this.state !== 'PLAYING' || !this.layout) return;
      const rect = canvas.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      const pad = this.layout.padRect;

      const nx = Math.max(0.02, Math.min(0.98, (px - pad.x) / pad.w));
      const ny = Math.max(0.02, Math.min(0.98, (py - pad.y) / pad.h));
      this.kinematics.stylusNorm.x = nx;
      this.kinematics.stylusNorm.y = ny;
    };

    canvas.addEventListener('pointerdown', (e) => {
      this.sound.init();
      if (this.state !== 'PLAYING') return;

      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      if (this.level && this.level.dualLane && this.layout) {
        const w = this.layout.wallRect;
        if (px >= w.x && px <= w.x + w.w && py >= w.y && py <= w.y + w.h) {
          const targetLane = py < (w.y + w.h * 0.5) ? 0 : 1;
          if (this.kinematics.activeLane !== targetLane) {
            this.switchLane(targetLane);
          }
          return;
        }
      }

      updateStylusFromPointer(e.clientX, e.clientY);
      this.pointerDown = true;
      if (this.saveSys.data.settings.toggleNib) {
        this.setEtching(!this.isEtching);
      } else {
        this.setEtching(true);
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (this.state !== 'PLAYING') return;
      updateStylusFromPointer(e.clientX, e.clientY);
    });

    window.addEventListener('pointerup', () => {
      this.pointerDown = false;
      if (this.state === 'PLAYING' && !this.saveSys.data.settings.toggleNib && !this.keys['Space']) {
        this.setEtching(false);
      }
    });

    canvas.addEventListener('wheel', (e) => {
      if (this.state !== 'PLAYING') return;
      e.preventDefault();
      this.adjustScale(e.deltaY < 0 ? 0.15 : -0.15);
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      this.sound.init();
      this.keys[e.code] = true;

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.state === 'PLAYING') this.pauseGame();
        else if (this.state === 'PAUSED') this.resumeGame();
      } else if (e.code === 'Backspace' && (this.state === 'PLAYING' || this.state === 'PAUSED' || this.state === 'GAMEOVER')) {
        e.preventDefault();
        this.startLevel(this.currentLevelNum);
      } else if (this.state === 'PLAYING') {
        if (e.code === 'Space') {
          e.preventDefault();
          if (this.saveSys.data.settings.toggleNib) {
            if (!e.repeat) this.setEtching(!this.isEtching);
          } else {
            this.setEtching(true);
          }
        } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyR') {
          if (!e.repeat) this.activateGyroStabilizer();
        } else if (e.code === 'KeyQ') {
          this.adjustScale(-0.18);
        } else if (e.code === 'KeyE') {
          this.adjustScale(0.18);
        } else if ((e.code === 'Tab' || e.code === 'KeyF') && this.level && this.level.dualLane) {
          e.preventDefault();
          this.switchLane(this.kinematics.activeLane === 0 ? 1 : 0);
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
      if (e.code === 'Space' && this.state === 'PLAYING' && !this.saveSys.data.settings.toggleNib && !this.pointerDown) {
        this.setEtching(false);
      }
    });

    document.getElementById('btn-menu-play').onclick = () => {
      this.sound.init();
      this.sound.playClick();
      this.startLevel(1);
    };

    document.getElementById('btn-menu-continue').onclick = () => {
      this.sound.init();
      this.sound.playClick();
      if (this.saveSys.data.checkpoint) {
        this.restoreCheckpoint(this.saveSys.data.checkpoint);
      } else {
        this.startLevel(this.saveSys.data.unlockedLevel || 1);
      }
    };

    document.getElementById('btn-menu-levels').onclick = () => {
      this.sound.init();
      this.sound.playClick();
      this.openLevelSelect();
    };

    document.getElementById('btn-menu-leaderboard').onclick = () => {
      this.sound.init();
      this.sound.playClick();
      this.openLeaderboard();
    };

    document.getElementById('btn-menu-achievements').onclick = () => {
      this.sound.init();
      this.sound.playClick();
      this.openAchievements();
    };

    document.getElementById('btn-menu-settings').onclick = () => {
      this.sound.init();
      this.sound.playClick();
      this.openSettings();
    };

    document.getElementById('btn-menu-credits').onclick = () => {
      this.sound.init();
      this.sound.playClick();
      this.showModal('modal-credits');
    };

    document.querySelectorAll('.btn-close-modal').forEach(btn => {
      btn.onclick = () => {
        this.sound.playClick(480);
        if (this.state === 'PAUSED') {
          this.showModal('modal-pause');
        } else {
          this.showModal('modal-main-menu');
          this.refreshMenuStats();
        }
      };
    });

    document.getElementById('btn-hud-save').onclick = () => {
      this.sound.playClick(680);
      this.saveSessionCheckpoint(true);
    };

    document.getElementById('btn-hud-restart').onclick = () => {
      this.sound.playClick();
      this.startLevel(this.currentLevelNum);
    };

    document.getElementById('btn-hud-mute').onclick = () => {
      this.saveSys.data.settings.muted = !this.saveSys.data.settings.muted;
      this.saveSys.save();
      this.sound.applyVolumes();
      this.updateMuteIcon();
    };

    document.getElementById('btn-hud-pause').onclick = () => {
      this.sound.playClick();
      this.pauseGame();
    };

    document.getElementById('btn-touch-nib').onclick = () => {
      this.sound.init();
      this.setEtching(!this.isEtching);
    };
    document.getElementById('btn-touch-gyro').onclick = () => {
      this.sound.init();
      this.activateGyroStabilizer();
    };
    document.getElementById('btn-touch-scale-down').onclick = () => this.adjustScale(-0.2);
    document.getElementById('btn-touch-scale-up').onclick = () => this.adjustScale(0.2);
    document.getElementById('btn-touch-lane').onclick = () => {
      if (this.level && this.level.dualLane) {
        this.switchLane(this.kinematics.activeLane === 0 ? 1 : 0);
      }
    };

    document.getElementById('btn-pause-resume').onclick = () => {
      this.sound.playClick();
      this.resumeGame();
    };
    document.getElementById('btn-pause-save').onclick = () => {
      this.sound.playClick(680);
      this.saveSessionCheckpoint(true);
    };
    document.getElementById('btn-pause-restart').onclick = () => {
      this.sound.playClick();
      this.startLevel(this.currentLevelNum);
    };
    document.getElementById('btn-pause-settings').onclick = () => {
      this.sound.playClick();
      this.openSettings();
    };
    document.getElementById('btn-pause-menu').onclick = () => {
      this.sound.playClick();
      this.returnToMenu();
    };

    document.getElementById('btn-end-next').onclick = () => {
      this.sound.playClick();
      const nextLvl = this.currentLevelNum < 4 ? this.currentLevelNum + 1 : 1;
      this.startLevel(nextLvl);
    };
    document.getElementById('btn-end-retry').onclick = () => {
      this.sound.playClick();
      this.startLevel(this.currentLevelNum);
    };
    document.getElementById('btn-end-menu').onclick = () => {
      this.sound.playClick();
      this.returnToMenu();
    };

    const musicSlider = document.getElementById('set-music-vol');
    const sfxSlider = document.getElementById('set-sfx-vol');
    const nibBtn = document.getElementById('set-nib-mode');
    const shakeBtn = document.getElementById('set-shake-mode');
    const contrastBtn = document.getElementById('set-contrast-mode');
    const fsBtn = document.getElementById('set-fullscreen');

    musicSlider.oninput = (e) => {
      this.saveSys.data.settings.musicVol = e.target.value / 100;
      this.saveSys.save();
      this.sound.applyVolumes();
    };
    sfxSlider.oninput = (e) => {
      this.saveSys.data.settings.sfxVol = e.target.value / 100;
      this.saveSys.save();
      this.sound.applyVolumes();
    };
    nibBtn.onclick = () => {
      this.saveSys.data.settings.toggleNib = !this.saveSys.data.settings.toggleNib;
      nibBtn.textContent = this.saveSys.data.settings.toggleNib ? 'Toggle Click' : 'Hold to Etch';
      this.saveSys.save();
      this.sound.playClick();
    };
    shakeBtn.onclick = () => {
      this.saveSys.data.settings.screenShake = !this.saveSys.data.settings.screenShake;
      shakeBtn.textContent = this.saveSys.data.settings.screenShake ? 'Enabled' : 'Disabled';
      this.saveSys.save();
      this.sound.playClick();
    };
    contrastBtn.onclick = () => {
      this.saveSys.data.settings.highContrast = !this.saveSys.data.settings.highContrast;
      contrastBtn.textContent = this.saveSys.data.settings.highContrast ? 'High Contrast' : 'Standard';
      this.saveSys.save();
      this.sound.playClick();
    };
    fsBtn.onclick = () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
    };
    document.getElementById('btn-reset-save').onclick = () => {
      this.saveSys.reset();
      this.sound.settings = this.saveSys.data.settings;
      this.sound.applyVolumes();
      this.syncSettingsUI();
      this.refreshMenuStats();
      this.showToast('Horologist progress reset.');
    };
  }

  onAuthenticated(authRes) {
    this.sound.settings = this.saveSys.data.settings;
    this.sound.applyVolumes();
    this.syncSettingsUI();
    this.state = 'MENU';
    this.refreshMenuStats();
    this.showModal('modal-main-menu');
    this.showToast(`Welcome, ${authRes.user.username}!`);
  }

  syncSettingsUI() {
    const s = this.saveSys.data.settings;
    document.getElementById('set-music-vol').value = Math.round(s.musicVol * 100);
    document.getElementById('set-sfx-vol').value = Math.round(s.sfxVol * 100);
    document.getElementById('set-nib-mode').textContent = s.toggleNib ? 'Toggle Click' : 'Hold to Etch';
    document.getElementById('set-shake-mode').textContent = s.screenShake ? 'Enabled' : 'Disabled';
    document.getElementById('set-contrast-mode').textContent = s.highContrast ? 'High Contrast' : 'Standard';
  }

  handleResize() {
    this.renderer.resize();
    if (this.level) {
      this.layout = this.renderer.getLayout(this.level.dualLane);
    }
  }

  showModal(modalId) {
    document.querySelectorAll('.modal-backdrop').forEach(el => el.classList.add('hidden'));
    if (modalId) {
      document.getElementById(modalId).classList.remove('hidden');
    }
  }

  showToast(msg) {
    const banner = document.getElementById('toast-banner');
    banner.textContent = msg;
    banner.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => banner.classList.remove('show'), 2800);
  }

  updateMuteIcon() {
    document.getElementById('btn-hud-mute').textContent = this.saveSys.data.settings.muted ? '🔇' : '🔊';
  }

  refreshMenuStats() {
    if (this.saveSys.currentUser) {
      const u = this.saveSys.currentUser;
      document.getElementById('menu-user-avatar').textContent = u.emblem;
      document.getElementById('menu-user-name').textContent = u.username;
      document.getElementById('menu-user-rank').textContent = this.saveSys.getRankTitle();
      document.getElementById('menu-sync-status').textContent = u.isGuest
        ? '● Local Guest Vault (Sign in to sync across devices)'
        : (window.CloudBridge?.enabled ? '● Cloud & Local Guild Vault Synchronized' : '● Local Guild Vault Synchronized');
    }

    const hs = this.saveSys.getTotalScore();
    const stars = (this.saveSys.data.stars[1] || 0) + (this.saveSys.data.stars[2] || 0) + (this.saveSys.data.stars[3] || 0);
    const honours = Object.values(this.saveSys.data.achievements).filter(Boolean).length;

    document.getElementById('menu-highscore').textContent = hs.toLocaleString();
    document.getElementById('menu-stars').textContent = `${stars} / 9`;
    document.getElementById('menu-honours').textContent = `${honours} / 8`;

    const contBtn = document.getElementById('btn-menu-continue');
    if (this.saveSys.data.checkpoint) {
      const cp = this.saveSys.data.checkpoint;
      contBtn.textContent = `▶ Resume Chamber ${cp.levelNum} (${cp.pct}% Traced)`;
    } else {
      contBtn.textContent = `▶ Continue Chamber ${this.saveSys.data.unlockedLevel || 1}`;
    }
  }

  openLevelSelect() {
    const container = document.getElementById('level-select-container');
    container.innerHTML = '';
    [1, 2, 3, 4].forEach(num => {
      const cfg = createLevelConfig(num);
      const unlocked = num === 4 ? (this.saveSys.data.unlockedLevel >= 2) : (num <= this.saveSys.data.unlockedLevel);
      const stars = this.saveSys.data.stars[num] || 0;
      const hs = this.saveSys.data.highScores[num] || 0;

      const card = document.createElement('div');
      card.className = `level-card ${unlocked ? '' : 'locked'}`;
      card.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
          <span class="hud-label">${cfg.tag}</span>
          <span style="color:var(--aether-gold); font-size:15px;">${num === 4 ? '∞' : ('★'.repeat(stars) + '☆'.repeat(3 - stars))}</span>
        </div>
        <h3 class="font-display" style="font-size:18px; color:#fff; margin-bottom:6px;">${cfg.name}</h3>
        <p style="font-size:12px; color:var(--text-muted); line-height:1.45; margin-bottom:12px;">${cfg.subtitle}</p>
        <div style="display:flex; justify-content:space-between; font-size:11px; font-family:'JetBrains Mono',monospace;">
          <span style="color:var(--aether-cyan);">${unlocked ? 'READY' : '🔒 LOCKED'}</span>
          <span style="color:var(--brass-light);">BEST: ${hs.toLocaleString()}</span>
        </div>
      `;
      if (unlocked) {
        card.onclick = () => {
          this.sound.playClick();
          this.startLevel(num);
        };
      }
      container.appendChild(card);
    });
    this.showModal('modal-levels');
  }

  openLeaderboard() {
    const list = document.getElementById('leaderboard-list');
    list.innerHTML = '';

    const entries = [
      { name: 'Arch-Horologist Cassini', emblem: '🪐', rank: 'Celestial Architect', score: 18450, isMe: false },
      { name: 'Lady Ada of Greenwich', emblem: '🔭', rank: 'Master Orrerist', score: 14200, isMe: false },
      { name: 'Master Harrison IV', emblem: '⏳', rank: 'Master Orrerist', score: 9850, isMe: false },
      { name: 'Apprentice Copernicus', emblem: '⚙️', rank: 'Journeyman Draughtsman', score: 5400, isMe: false }
    ];

    Object.values(this.saveSys.accounts).forEach(acc => {
      const s = acc.saveData?.highScores || {};
      const tot = (s[1] || 0) + (s[2] || 0) + (s[3] || 0) + (s[4] || 0);
      const isMe = this.saveSys.currentUser && acc.id === this.saveSys.currentUser.id;
      entries.push({
        name: acc.username + (isMe ? ' (You)' : ''),
        emblem: acc.emblem || '🧭',
        rank: isMe ? this.saveSys.getRankTitle() : 'Guild Horologist',
        score: tot,
        isMe
      });
    });

    entries.sort((a, b) => b.score - a.score);

    entries.slice(0, 8).forEach((row, idx) => {
      const div = document.createElement('div');
      div.className = `ledger-row ${row.isMe ? 'is-me' : ''}`;
      div.innerHTML = `
        <div style="display:flex; align-items:center; gap:10px;">
          <span class="font-mono" style="width:24px; color:var(--brass-light); font-weight:700;">#${idx + 1}</span>
          <span style="font-size:18px;">${row.emblem}</span>
          <div>
            <div style="font-weight:700; color:${row.isMe ? 'var(--aether-cyan)' : '#fff'};">${row.name}</div>
            <div style="font-size:11px; color:var(--text-muted);">${row.rank}</div>
          </div>
        </div>
        <div class="font-mono" style="font-weight:700; color:var(--aether-gold); font-size:14px;">
          ${row.score.toLocaleString()} pts
        </div>
      `;
      list.appendChild(div);
    });

    this.showModal('modal-leaderboard');
  }

  openAchievements() {
    const list = document.getElementById('achievements-list');
    list.innerHTML = '';
    ACHIEVEMENT_META.forEach(item => {
      const unlocked = !!this.saveSys.data.achievements[item.id];
      const div = document.createElement('div');
      div.className = `achievement-item ${unlocked ? 'unlocked' : ''}`;
      div.innerHTML = `
        <div style="font-size:24px;">${unlocked ? item.icon : '🔒'}</div>
        <div style="flex:1;">
          <div style="font-weight:700; font-size:14px; color:${unlocked ? 'var(--aether-gold)' : '#94a3b8'};">${item.title}</div>
          <div style="font-size:12px; color:var(--text-muted);">${item.desc}</div>
        </div>
        <div style="font-family:'JetBrains Mono',monospace; font-size:11px; color:${unlocked ? '#10b981' : '#64748b'};">
          ${unlocked ? 'UNLOCKED' : 'LOCKED'}
        </div>
      `;
      list.appendChild(div);
    });
    this.showModal('modal-achievements');
  }

  openSettings() {
    this.syncSettingsUI();
    this.showModal('modal-settings');
  }

  startLevel(levelNum) {
    this.currentLevelNum = levelNum;
    this.level = createLevelConfig(levelNum);
    this.layout = this.renderer.getLayout(this.level.dualLane);
    this.kinematics.reset(this.level.defaultScale);
    this.particles.clear();
    this.playerTrail = [];

    this.elapsed = 0;
    this.timeRemaining = this.level.timeLimit;
    this.integrity = 100;
    this.score = 0;
    this.gearsCollected = 0;
    this.totalStrokes = 0;
    this.accurateStrokes = 0;
    this.invulnTimer = 0;
    this.gyroCharge = 100;
    this.gyroTimer = 0;
    this.shakeTimer = 0;
    this.isEtching = false;
    this.pointerDown = false;

    this.state = 'PLAYING';
    this.showModal(null);
    document.getElementById('hud-layer').style.display = 'flex';
    document.getElementById('hud-user-avatar').textContent = this.saveSys.currentUser?.emblem || '🧭';
    document.getElementById('hud-level-tag').textContent = this.level.tag;
    document.getElementById('hud-level-name').textContent = this.level.name;
    document.getElementById('btn-touch-lane').style.display = this.level.dualLane ? 'inline-flex' : 'none';
    this.updateMuteIcon();
    this.updateTouchNibLabel();
    this.showToast(`${this.level.tag}: ${this.level.name}`);
  }

  saveSessionCheckpoint(notify = false) {
    if (!this.level) return;
    const tracedMask = this.level.nodes.map(n => (n.traced ? 1 : 0));
    const tracedCount = tracedMask.reduce((a, b) => a + b, 0);
    const pct = Math.round((tracedCount / this.level.nodes.length) * 100);

    this.saveSys.data.checkpoint = {
      levelNum: this.currentLevelNum,
      elapsed: this.elapsed,
      timeRemaining: this.timeRemaining,
      integrity: this.integrity,
      score: this.score,
      gearsCollected: this.gearsCollected,
      gyroCharge: this.gyroCharge,
      scaleRatio: this.kinematics.scaleRatio,
      activeLane: this.kinematics.activeLane,
      tracedMask,
      gearsMask: this.level.gears.map(g => (g.collected ? 1 : 0)),
      pct
    };
    this.saveSys.save();
    if (notify) this.showToast(`💾 Session Checkpoint Saved (${pct}% Traced)`);
  }

  restoreCheckpoint(cp) {
    this.startLevel(cp.levelNum);
    this.elapsed = cp.elapsed || 0;
    this.timeRemaining = cp.timeRemaining || this.level.timeLimit;
    this.integrity = cp.integrity || 100;
    this.score = cp.score || 0;
    this.gearsCollected = cp.gearsCollected || 0;
    this.gyroCharge = cp.gyroCharge ?? 100;
    this.kinematics.scaleRatio = cp.scaleRatio || this.level.defaultScale;
    this.kinematics.activeLane = cp.activeLane || 0;

    if (cp.tracedMask && cp.tracedMask.length === this.level.nodes.length) {
      cp.tracedMask.forEach((flag, idx) => {
        this.level.nodes[idx].traced = flag === 1;
      });
    }
    if (cp.gearsMask && cp.gearsMask.length === this.level.gears.length) {
      cp.gearsMask.forEach((flag, idx) => {
        this.level.gears[idx].collected = flag === 1;
      });
    }
    this.showToast(`▶ Restored Checkpoint (${cp.pct}% Traced)`);
  }

  activateGyroStabilizer() {
    if (this.gyroTimer > 0) return;
    if (this.gyroCharge < 100) {
      this.showToast(`⚡ Gyro-Stabilizer Charging (${Math.round(this.gyroCharge)}%)`);
      return;
    }
    this.gyroCharge = 0;
    this.gyroTimer = 5.5;
    this.sound.playGyroActivate();
    this.showToast('⚡ Gyro-Stabilizer Active! Tidal Drift Neutralized & Epicycles Slowed (5.5s)');
    this.saveSys.data.gyroUses = (this.saveSys.data.gyroUses || 0) + 1;
    this.saveSys.unlockAchievement('gyro_savant', () => this.showToast('🏆 Honour Unlocked: Chrono-Gyro Savant!'));
  }

  pauseGame() {
    if (this.state !== 'PLAYING') return;
    this.state = 'PAUSED';
    this.setEtching(false);
    this.showModal('modal-pause');
  }

  resumeGame() {
    if (this.state !== 'PAUSED') return;
    this.state = 'PLAYING';
    this.showModal(null);
  }

  returnToMenu() {
    this.state = 'MENU';
    this.setEtching(false);
    document.getElementById('hud-layer').style.display = 'none';
    this.refreshMenuStats();
    this.showModal('modal-main-menu');
  }

  setEtching(active) {
    if (this.isEtching === active) return;
    this.isEtching = active;
    this.sound.playNibToggle(active);
    this.updateTouchNibLabel();
    if (active) {
      this.playerTrail.push({
        x: this.kinematics.scribeWorld.x,
        y: this.kinematics.scribeWorld.y,
        connected: false,
        accurate: true
      });
    }
  }

  updateTouchNibLabel() {
    const btn = document.getElementById('btn-touch-nib');
    if (btn) btn.textContent = this.isEtching ? '✒ NIB: DOWN' : '✒ NIB: UP';
  }

  adjustScale(delta) {
    const prev = this.kinematics.scaleRatio;
    this.kinematics.scaleRatio = Math.max(
      this.kinematics.minScale,
      Math.min(this.kinematics.maxScale, +(prev + delta).toFixed(2))
    );
    if (this.kinematics.scaleRatio !== prev) {
      this.sound.playGearShift(this.kinematics.scaleRatio);
    }
  }

  switchLane(targetLane) {
    if (!this.level || !this.level.dualLane) return;
    this.setEtching(false);
    this.kinematics.activeLane = targetLane;
    this.sound.playGearShift(targetLane === 0 ? 3.5 : 2.5);
    this.showToast(targetLane === 0 ? 'Switched to Upper Celestial Lane' : 'Switched to Lower Celestial Lane');
  }

  update(dt) {
    if (this.state !== 'PLAYING' || !this.level) {
      this.sound.updateContinuous(dt, false, false, 0, 0);
      return;
    }

    this.elapsed += dt;
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.shakeTimer > 0) this.shakeTimer -= dt;

    if (this.gyroTimer > 0) {
      this.gyroTimer = Math.max(0, this.gyroTimer - dt);
    } else if (this.gyroCharge < 100) {
      this.gyroCharge = Math.min(100, this.gyroCharge + dt * 7.5);
    }
    const gyroActive = this.gyroTimer > 0;

    const moveSpeed = 0.48;
    let vx = 0, vy = 0;
    if (this.keys['ArrowLeft'] || this.keys['KeyA']) vx -= moveSpeed;
    if (this.keys['ArrowRight'] || this.keys['KeyD']) vx += moveSpeed;
    if (this.keys['ArrowUp'] || this.keys['KeyW']) vy -= moveSpeed;
    if (this.keys['ArrowDown'] || this.keys['KeyS']) vy += moveSpeed;

    if (vx !== 0 || vy !== 0) {
      this.kinematics.stylusNorm.x = Math.max(0.02, Math.min(0.98, this.kinematics.stylusNorm.x + vx * dt));
      this.kinematics.stylusNorm.y = Math.max(0.02, Math.min(0.98, this.kinematics.stylusNorm.y + vy * dt));
    }

    const omega = (Math.PI * 2) / this.level.tidePeriod;
    const phase = this.elapsed * omega;
    this.tideVal = Math.sin(phase) * this.level.tideAmplitude;

    const halfPeriod = this.level.tidePeriod * 0.5;
    this.tideReversalCountdown = halfPeriod - (this.elapsed % halfPeriod);

    const currentSign = this.tideVal >= 0 ? 1 : -1;
    if (currentSign !== this.prevTideSign) {
      this.prevTideSign = currentSign;
      this.sound.playTideReversal(currentSign > 0);
      this.showToast(currentSign > 0 ? '🌊 Tide Reversal: FLOOD Surge Rising!' : '🌊 Tide Reversal: EBB Current Pulling!');
    }
    this.tidePhaseName = this.tideVal >= 0 ? 'FLOOD' : 'EBB';

    const damping = gyroActive ? 0.15 : 1.0;
    const tideForceY = -this.tideVal * damping;
    const tideForceX = Math.cos(phase) * this.level.tideAmplitude * 0.45 * damping;
    this.kinematics.stylusNorm.y = Math.max(0.02, Math.min(0.98, this.kinematics.stylusNorm.y + tideForceY * 0.032 * dt));

    this.lastScribePos.x = this.kinematics.scribeWorld.x;
    this.lastScribePos.y = this.kinematics.scribeWorld.y;
    this.kinematics.solve(this.layout, tideForceY, tideForceX, dt);

    const scribeX = this.kinematics.scribeWorld.x;
    const scribeY = this.kinematics.scribeWorld.y;
    const scribeSpeed = Math.hypot(scribeX - this.lastScribePos.x, scribeY - this.lastScribePos.y) / (dt || 0.016);

    const timeDilation = gyroActive ? 0.42 : 1.0;
    for (const arm of this.level.retrogradeArms) {
      if (this.elapsed < arm.activationDelay) {
        arm.active = false;
        arm.remainingDelay = arm.activationDelay - this.elapsed;
        arm.angle += Math.sin(this.elapsed * 2) * 0.15 * dt;
      } else {
        arm.active = true;
        const angularVel = arm.baseSpeed + Math.sin(this.elapsed * arm.retrogradeFreq) * arm.retrogradeAmp;
        arm.angle += angularVel * dt * timeDilation;
        arm.isRetrograde = Math.sign(angularVel) !== Math.sign(arm.baseSpeed);
      }

      if (arm.active && this.isEtching && this.invulnTimer <= 0 && arm.worldTip) {
        const distToTip = Math.hypot(scribeX - arm.worldTip.x, scribeY - arm.worldTip.y);
        if (distToTip <= arm.radius + 11) {
          this.handleArmCollision(scribeX, scribeY, arm.name);
        }
      }
    }

    const wall = this.layout.wallRect;
    const projectPoint = (nx, ny, lane) => {
      if (!this.level.dualLane) {
        return {
          x: wall.x + wall.w * 0.08 + nx * (wall.w * 0.84),
          y: wall.y + wall.h * 0.08 + ny * (wall.h * 0.84)
        };
      } else {
        const laneH = wall.h * 0.41;
        const laneCenterY = lane === 0 ? wall.y + wall.h * 0.27 : wall.y + wall.h * 0.73;
        return {
          x: wall.x + wall.w * 0.08 + nx * (wall.w * 0.84),
          y: (laneCenterY - laneH * 0.5) + ny * laneH
        };
      }
    };

    if (this.level.checkpoints) {
      for (const cp of this.level.checkpoints) {
        if (cp.triggered || cp.lane !== this.kinematics.activeLane) continue;
        const cpp = projectPoint(cp.nx, cp.ny, cp.lane);
        if (Math.hypot(scribeX - cpp.x, scribeY - cpp.y) < 22) {
          cp.triggered = true;
          this.score += 300;
          this.sound.playGearShift(3.8);
          this.saveSessionCheckpoint(false);
          this.showToast('📍 Calibration Checkpoint Locked! (+300 pts)');
        }
      }
    }

    for (const g of this.level.gears) {
      if (g.collected || g.lane !== this.kinematics.activeLane) continue;
      const gp = projectPoint(g.nx, g.ny, g.lane);
      if (Math.hypot(scribeX - gp.x, scribeY - gp.y) < 24) {
        g.collected = true;
        this.gearsCollected++;
        this.score += 500;
        this.integrity = Math.min(100, this.integrity + 10);
        this.gyroCharge = Math.min(100, this.gyroCharge + 40);
        this.sound.playCollectGear();
        this.particles.spawnGearBurst(gp.x, gp.y);
        this.showToast(`⚙ Aether Node Recovered! (+500 pts, +10% Integrity, +40% Gyro)`);

        this.saveSys.data.totalGearsCollected++;
        if (this.saveSys.data.totalGearsCollected >= 6) {
          this.saveSys.unlockAchievement('gear_collector', () => this.showToast('🏆 Honour Unlocked: Aether Antiquarian!'));
        }
      }
    }

    if (this.isEtching) {
      let minDist = Infinity;
      for (const node of this.level.nodes) {
        if (node.lane !== this.kinematics.activeLane) continue;
        const pt = projectPoint(node.nx, node.ny, node.lane);
        const d = Math.hypot(scribeX - pt.x, scribeY - pt.y);
        if (d < minDist) minDist = d;
        if (!node.traced && d <= 22) {
          node.traced = true;
          this.score += 45;
        }
      }

      const isAccurate = minDist <= 24;
      if (scribeSpeed > 5) {
        this.totalStrokes++;
        if (isAccurate) this.accurateStrokes++;
        this.particles.spawnEtchSpark(scribeX, scribeY, isAccurate);

        const lastPt = this.playerTrail[this.playerTrail.length - 1];
        if (!lastPt || Math.hypot(scribeX - lastPt.x, scribeY - lastPt.y) > 4) {
          this.playerTrail.push({
            x: scribeX,
            y: scribeY,
            connected: true,
            accurate: isAccurate
          });
          if (this.playerTrail.length > 900) this.playerTrail.shift();
        }
      }
    }

    this.particles.update(dt);
    this.sound.updateContinuous(dt, true, this.isEtching, scribeSpeed, this.tideVal);
    this.updateHUD();

    const tracedCount = this.level.nodes.filter(n => n.traced).length;
    const completionPct = (tracedCount / this.level.nodes.length) * 100;

    if (completionPct >= 95) {
      if (this.level.endless) {
        this.advanceEndlessWave();
      } else {
        this.handleVictory();
      }
    } else if (this.integrity <= 0 || this.timeRemaining <= 0) {
      this.handleGameOver(this.integrity <= 0 ? 'Pantograph Linkage Shattered!' : 'Celestial Chronometer Expired!');
    }
  }

  advanceEndlessWave() {
    this.level.wave++;
    this.timeRemaining = Math.min(120, this.timeRemaining + 28);
    this.score += 1200;
    this.level.tideAmplitude = Math.min(1.25, this.level.tideAmplitude + 0.08);
    this.level.nodes = generateProceduralConstellation(this.level.wave);
    this.playerTrail = [];
    this.sound.playVictory();
    this.showToast(`✨ Constellation ${this.level.wave - 1} Complete! +28s Chronometer Bonus!`);

    if (this.score >= 3500) {
      this.saveSys.unlockAchievement('endless_voyager', () => this.showToast('🏆 Honour Unlocked: Chrono-Trial Voyager!'));
    }
    if (this.score > (this.saveSys.data.highScores[4] || 0)) {
      this.saveSys.data.highScores[4] = this.score;
      this.saveSys.save();
    }
  }

  handleArmCollision(x, y, armName) {
    this.invulnTimer = 1.15;
    this.shakeTimer = 0.32;
    this.integrity = Math.max(0, this.integrity - 25);
    this.setEtching(false);
    this.sound.playCollisionSpark();
    this.particles.spawnCollisionBurst(x, y);
    this.showToast(`⚠ Impact with ${armName}! (-25% Integrity)`);
  }

  updateHUD() {
    const tracedCount = this.level.nodes.filter(n => n.traced).length;
    const pct = Math.min(100, Math.round((tracedCount / this.level.nodes.length) * 100));

    document.getElementById('hud-integrity-fill').style.width = `${this.integrity}%`;
    document.getElementById('hud-integrity-fill').style.background =
      this.integrity > 50 ? 'linear-gradient(90deg, #10b981, #38f2ff)' :
      this.integrity > 25 ? 'linear-gradient(90deg, #f59e0b, #fde047)' : '#ef4444';
    document.getElementById('hud-integrity-text').textContent = `${Math.round(this.integrity)}%`;

    document.getElementById('hud-progress-fill').style.width = `${pct}%`;
    document.getElementById('hud-progress-text').textContent = `${pct}%`;

    const gyroFill = document.getElementById('hud-gyro-fill');
    const gyroText = document.getElementById('hud-gyro-text');
    if (this.gyroTimer > 0) {
      gyroFill.style.width = `${(this.gyroTimer / 5.5) * 100}%`;
      gyroText.textContent = `${this.gyroTimer.toFixed(1)}s`;
      gyroText.style.color = '#38f2ff';
    } else {
      gyroFill.style.width = `${this.gyroCharge}%`;
      gyroText.textContent = this.gyroCharge >= 100 ? 'READY' : `${Math.round(this.gyroCharge)}%`;
      gyroText.style.color = this.gyroCharge >= 100 ? '#c084fc' : '#94a3b8';
    }

    const tidePill = document.getElementById('hud-tide-pill');
    const isFlood = this.tideVal >= 0;
    tidePill.style.color = isFlood ? 'var(--tide-flood)' : 'var(--tide-ebb)';
    document.getElementById('hud-tide-arrow').textContent = isFlood ? '▲' : '▼';
    document.getElementById('hud-tide-name').textContent = `${this.tidePhaseName} ${this.tideVal >= 0 ? '+' : ''}${this.tideVal.toFixed(2)}`;
    document.getElementById('hud-tide-timer').textContent = `${this.tideReversalCountdown.toFixed(1)}s`;

    document.getElementById('hud-scale-val').textContent = `${this.kinematics.scaleRatio.toFixed(2)}x`;
    document.getElementById('hud-gears-val').textContent = `${this.gearsCollected} / ${this.level.gears.length}`;

    const mins = Math.floor(this.timeRemaining / 60);
    const secs = Math.floor(this.timeRemaining % 60);
    document.getElementById('hud-time-val').textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    document.getElementById('hud-score-val').textContent = String(this.score).padStart(5, '0');
  }

  handleVictory() {
    this.state = 'VICTORY';
    this.setEtching(false);
    this.sound.playVictory();
    this.saveSys.data.checkpoint = null;

    const accuracy = this.totalStrokes > 0
      ? Math.min(100, Math.round((this.accurateStrokes / this.totalStrokes) * 100))
      : 100;
    const timeBonus = Math.round(this.timeRemaining * 18);
    const integrityBonus = Math.round(this.integrity * 10);
    const finalScore = this.score + timeBonus + integrityBonus;

    let stars = 1;
    if (accuracy >= 78 && this.integrity >= 50) stars = 2;
    if (accuracy >= 88 && this.integrity >= 75) stars = 3;

    if (this.currentLevelNum === 1) {
      this.saveSys.data.unlockedLevel = Math.max(this.saveSys.data.unlockedLevel, 2);
      this.saveSys.unlockAchievement('first_trace');
    } else if (this.currentLevelNum === 2) {
      this.saveSys.data.unlockedLevel = Math.max(this.saveSys.data.unlockedLevel, 3);
      this.saveSys.unlockAchievement('split_lane_adept');
    } else if (this.currentLevelNum === 3) {
      this.saveSys.unlockAchievement('grand_horologist');
    }
    if (accuracy >= 90) this.saveSys.unlockAchievement('tidal_master');
    if (this.integrity === 100) this.saveSys.unlockAchievement('retrograde_dodger');

    this.saveSys.data.highScores[this.currentLevelNum] = Math.max(
      this.saveSys.data.highScores[this.currentLevelNum] || 0,
      finalScore
    );
    this.saveSys.data.stars[this.currentLevelNum] = Math.max(
      this.saveSys.data.stars[this.currentLevelNum] || 0,
      stars
    );
    this.saveSys.save();

    document.getElementById('end-badge').textContent = `${this.level.tag} CALIBRATED`;
    document.getElementById('end-title').textContent = this.currentLevelNum === 3
      ? 'Grand Astrolabe Synchronized!'
      : 'Celestial Blueprint Inscribed!';
    document.getElementById('end-stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    document.getElementById('end-subtitle').textContent =
      `Precision trace completed with ${accuracy}% harmonic alignment and ${this.gearsCollected}/${this.level.gears.length} Aether Nodes.`;
    document.getElementById('end-stat-acc').textContent = `${accuracy}%`;
    document.getElementById('end-stat-hp').textContent = `${Math.round(this.integrity)}%`;
    document.getElementById('end-stat-time').textContent = `+${timeBonus}`;
    document.getElementById('end-stat-score').textContent = String(finalScore).padStart(5, '0');

    const nextBtn = document.getElementById('btn-end-next');
    nextBtn.style.display = 'inline-flex';
    const nextLabels = {
      1: 'Chamber II: Retrograde Observatory ➔',
      2: 'Chamber III: Grand Astrolabe ➔',
      3: 'Endless Chrono-Trial ➔',
      4: 'Chamber I ➔'
    };
    nextBtn.textContent = nextLabels[this.currentLevelNum] || 'Next Chamber ➔';

    this.showModal('modal-end');
  }

  handleGameOver(reason) {
    this.state = 'GAMEOVER';
    this.setEtching(false);
    this.sound.playGameOver();

    if (this.level && this.level.endless && this.score > (this.saveSys.data.highScores[4] || 0)) {
      this.saveSys.data.highScores[4] = this.score;
      this.saveSys.save();
    }

    const accuracy = this.totalStrokes > 0
      ? Math.min(100, Math.round((this.accurateStrokes / this.totalStrokes) * 100))
      : 0;

    document.getElementById('end-badge').textContent = this.level?.endless ? `WAVE ${this.level.wave} CONCLUDED` : 'CALIBRATION FAILED';
    document.getElementById('end-title').textContent = this.level?.endless ? 'Chrono-Trial Complete' : 'Escapement Disrupted';
    document.getElementById('end-stars').textContent = this.level?.endless ? '★★★' : '☆☆☆';
    document.getElementById('end-subtitle').textContent = reason;
    document.getElementById('end-stat-acc').textContent = `${accuracy}%`;
    document.getElementById('end-stat-hp').textContent = `${Math.round(this.integrity)}%`;
    document.getElementById('end-stat-time').textContent = '+0';
    document.getElementById('end-stat-score').textContent = String(this.score).padStart(5, '0');
    document.getElementById('btn-end-next').style.display = 'none';

    this.showModal('modal-end');
  }

  getCurrentHintText() {
    if (!this.level || !this.level.tutorialHints) return null;
    const hints = this.level.tutorialHints;
    const idx = Math.min(hints.length - 1, Math.floor(this.elapsed / 9));
    return hints[idx];
  }

  loop(timestamp) {
    if (!this.lastTimestamp) this.lastTimestamp = timestamp;
    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(rawDt, 0.05);

    this.update(dt);

    const shakeOffset = (this.shakeTimer > 0 && this.saveSys.data.settings.screenShake)
      ? { x: (Math.random() - 0.5) * 12, y: (Math.random() - 0.5) * 12 }
      : { x: 0, y: 0 };

    this.renderer.render({
      time: timestamp / 1000,
      level: this.level,
      kinematics: this.kinematics,
      layout: this.layout,
      tideVal: this.tideVal,
      tidePhaseName: this.tidePhaseName,
      isEtching: this.isEtching,
      particles: this.particles,
      playerTrail: this.playerTrail,
      hintText: this.state === 'PLAYING' ? this.getCurrentHintText() : null,
      gyroActive: this.gyroTimer > 0,
      highContrast: this.saveSys.data.settings.highContrast,
      shakeOffset
    });

    requestAnimationFrame((ts) => this.loop(ts));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.game = new GameController();
});