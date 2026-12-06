class OrrerySoundManager {
  constructor() {
    this.ctx = null;
    this.isMuted = false;
    this.isInitialized = false;
    
    // Continuous sound nodes
    this.etchingNode = null;
    this.etchingGain = null;
    this.tideNode = null;
    this.tideFilter = null;
    this.tideGain = null;
  }

  init() {
    if (this.isInitialized) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    
    this.ctx = new AudioCtx();
    this.isInitialized = true;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  // 1. Soft scratching/etching friction sound while nib draws
  startEtching() {
    if (!this.isInitialized || this.isMuted || this.etchingNode) return;
    
    // White noise buffer for friction
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.etchingNode = this.ctx.createBufferSource();
    this.etchingNode.buffer = buffer;
    this.etchingNode.loop = true;

    // Bandpass filter to sculpt stone/parchment friction texture
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400;
    filter.Q.value = 2.5;

    this.etchingGain = this.ctx.createGain();
    this.etchingGain.gain.setValueAtTime(0.08, this.ctx.currentTime);

    this.etchingNode.connect(filter);
    filter.connect(this.etchingGain);
    this.etchingGain.connect(this.ctx.destination);

    this.etchingNode.start();
  }

  stopEtching() {
    if (this.etchingNode) {
      try {
        this.etchingNode.stop();
        this.etchingNode.disconnect();
      } catch (e) {}
      this.etchingNode = null;
      this.etchingGain = null;
    }
  }

  // 2. Clicking clockwork gear ticks when joints rotate
  playGearTick() {
    if (!this.isInitialized || this.isMuted) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(80, t + 0.03);

    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + 0.04);
  }

  // 3. Low ambient whoosh that shifts pitch during EBB and FLOOD tides
  updateTideWhoosh(force) {
    if (!this.isInitialized || this.isMuted) return;
    const t = this.ctx.currentTime;

    if (!this.tideNode) {
      const bufferSize = this.ctx.sampleRate * 3;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.tideNode = this.ctx.createBufferSource();
      this.tideNode.buffer = buffer;
      this.tideNode.loop = true;

      this.tideFilter = this.ctx.createBiquadFilter();
      this.tideFilter.type = 'lowpass';
      this.tideFilter.frequency.value = 180;

      this.tideGain = this.ctx.createGain();
      this.tideGain.gain.value = 0.04;

      this.tideNode.connect(this.tideFilter);
      this.tideFilter.connect(this.tideGain);
      this.tideGain.connect(this.ctx.destination);

      this.tideNode.start();
    }

    const absForce = Math.abs(force);
    const targetFreq = 120 + absForce * 320;
    const targetGain = 0.02 + absForce * 0.09;

    this.tideFilter.frequency.setTargetAtTime(targetFreq, t, 0.2);
    this.tideGain.gain.setTargetAtTime(targetGain, t, 0.2);
  }

  // 4. Metallic clang and spring-recoil on planetary arm collisions
  playCollisionClang() {
    if (!this.isInitialized || this.isMuted) return;
    const t = this.ctx.currentTime;

    // Dual dissonant oscillators for metallic chime
    [310, 415, 622].forEach(freq => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.4, t + 0.35);

      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(t);
      osc.stop(t + 0.4);
    });

    // Spring recoil noise burst
    const bufferSize = this.ctx.sampleRate * 0.25;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.06));
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 800;

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.25, t);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.ctx.destination);

    noise.start(t);
  }

  // 5. Grand chime on blueprint / level completion
  playCompletionChime() {
    if (!this.isInitialized || this.isMuted) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6

    notes.forEach((freq, idx) => {
      const noteTime = t + idx * 0.12;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, noteTime);

      gain.gain.setValueAtTime(0, noteTime);
      gain.gain.linearRampToValueAtTime(0.2, noteTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, noteTime + 0.9);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(noteTime);
      osc.stop(noteTime + 0.95);
    });
  }
}

// Instantiate global sound manager
window.orrerySound = new OrrerySoundManager();

// Auto-initialize audio context on first user click or keypress
['click', 'keydown', 'mousedown'].forEach(evt => {
  window.addEventListener(evt, () => {
    if (window.orrerySound && !window.orrerySound.isInitialized) {
      window.orrerySound.init();
    }
  }, { once: true });
});