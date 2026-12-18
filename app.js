/* ==========================================================================
   Evening Desk / Zen Cafe / Sunset Terrace / Midnight Lounge
   Timer state, persistent tasks & quick notes, Glass/Zen view modes,
   dynamic scene titles, and calibrated Web Audio lo-fi soundscape engine
   ========================================================================== */

(() => {
  "use strict";

  const STORAGE_KEY = "lofi_pomodoro_v2";
  const RING_CIRCUMFERENCE = 2 * Math.PI * 122;

  const THEME_META = {
    amber: {
      title: "Evening Desk",
      subtitle: "Rainy amber lamp & late focus",
    },
    matcha: {
      title: "Zen Cafe",
      subtitle: "Steaming matcha & quiet cedar window",
    },
    clay: {
      title: "Sunset Terrace",
      subtitle: "Golden rooftops & spinning vinyl",
    },
    plum: {
      title: "Midnight Lounge",
      subtitle: "Starry loft, warm synths & night air",
    },
  };

  const DEFAULT_DURATIONS = {
    focus: 25,
    shortBreak: 5,
    longBreak: 15,
  };

  const MODE_LABELS = {
    focus: "Focus",
    shortBreak: "Short break",
    longBreak: "Long break",
  };

  const DEFAULT_TASKS = [
    { id: "seed-1", text: "Wrap up evening review", done: false },
    { id: "seed-2", text: "Outline tomorrow's top priority", done: false },
  ];

  // --------------------------------------------------------------------------
  // Persistent State
  // --------------------------------------------------------------------------
  function loadSavedState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  const saved = loadSavedState();

  const state = {
    mode: "focus",
    durations: {
      ...DEFAULT_DURATIONS,
      ...(saved?.durations || {}),
    },
    autoStart: Boolean(saved?.autoStart),
    theme: saved?.theme && THEME_META[saved.theme] ? saved.theme : "amber",
    viewMode: saved?.viewMode === "glass" ? "glass" : "normal",
    round: 1,
    completedRounds: 0,
    remainingSec: (saved?.durations?.focus ?? DEFAULT_DURATIONS.focus) * 60,
    totalSec: (saved?.durations?.focus ?? DEFAULT_DURATIONS.focus) * 60,
    isRunning: false,
    intervalId: null,
    endTimestamp: null,
    tasks: Array.isArray(saved?.tasks) ? saved.tasks : [...DEFAULT_TASKS],
    pinnedTaskId: saved?.pinnedTaskId ?? (saved?.tasks ? null : "seed-1"),
    notes: typeof saved?.notes === "string" ? saved.notes : "",
    audio: {
      masterEnabled: saved?.audio?.masterEnabled ?? true,
      chimeEnabled: saved?.audio?.chimeEnabled ?? true,
      drumsEnabled: false,
      chordsEnabled: false,
      rainEnabled: false,
      vinylEnabled: false,
      drumsVolume: saved?.audio?.drumsVolume ?? 65,
      chordsVolume: saved?.audio?.chordsVolume ?? 55,
      rainVolume: saved?.audio?.rainVolume ?? 40,
      vinylVolume: saved?.audio?.vinylVolume ?? 35,
    },
  };

  function persistState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          durations: state.durations,
          autoStart: state.autoStart,
          theme: state.theme,
          viewMode: state.viewMode === "zen" ? "normal" : state.viewMode,
          tasks: state.tasks,
          pinnedTaskId: state.pinnedTaskId,
          notes: state.notes,
          audio: {
            masterEnabled: state.audio.masterEnabled,
            chimeEnabled: state.audio.chimeEnabled,
            drumsVolume: state.audio.drumsVolume,
            chordsVolume: state.audio.chordsVolume,
            rainVolume: state.audio.rainVolume,
            vinylVolume: state.audio.vinylVolume,
          },
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  // --------------------------------------------------------------------------
  // DOM References
  // --------------------------------------------------------------------------
  const dom = {
    html: document.documentElement,
    brandTitle: document.getElementById("brand-title"),
    brandSubtitle: document.getElementById("brand-subtitle"),
    sceneLayers: document.querySelectorAll(".scene-layer"),
    glassModeBtn: document.getElementById("glass-mode-btn"),
    zenModeBtn: document.getElementById("zen-mode-btn"),
    zenModeLabel: document.getElementById("zen-mode-label"),
    zenDigits: document.getElementById("zen-digits"),
    zenPlayBtn: document.getElementById("zen-play-btn"),
    zenExitBtn: document.getElementById("zen-exit-btn"),
    themeInputs: document.querySelectorAll('input[name="theme"]'),
    masterSoundBtn: document.getElementById("master-sound-btn"),
    masterSoundLabel: document.getElementById("master-sound-label"),
    modeTabs: document.querySelectorAll(".mode-tab"),
    ringProgress: document.getElementById("ring-progress"),
    timerStatus: document.getElementById("timer-status"),
    timerDisplay: document.getElementById("timer-display"),
    activeTaskPreview: document.getElementById("active-task-preview"),
    roundDots: document.querySelectorAll(".round-dot"),
    roundCaption: document.getElementById("round-caption"),
    startPauseBtn: document.getElementById("start-pause-btn"),
    resetBtn: document.getElementById("reset-btn"),
    skipBtn: document.getElementById("skip-btn"),
    durationsSummary: document.getElementById("durations-summary"),
    inputFocus: document.getElementById("input-focus"),
    inputShort: document.getElementById("input-short"),
    inputLong: document.getElementById("input-long"),
    autoStartToggle: document.getElementById("auto-start-toggle"),
    resetDefaultsBtn: document.getElementById("reset-defaults-btn"),
    notesInput: document.getElementById("quick-notes-input"),
    notesStatus: document.getElementById("notes-status"),
    clearNotesBtn: document.getElementById("clear-notes-btn"),
    taskCounter: document.getElementById("task-counter"),
    taskForm: document.getElementById("task-form"),
    taskInput: document.getElementById("task-input"),
    taskList: document.getElementById("task-list"),
    clearDoneBtn: document.getElementById("clear-done-btn"),
    playMixBtn: document.getElementById("play-mix-btn"),
    testChimeBtn: document.getElementById("test-chime-btn"),
    drumsToggle: document.getElementById("drums-toggle"),
    drumsVolume: document.getElementById("drums-volume"),
    chordsToggle: document.getElementById("chords-toggle"),
    chordsVolume: document.getElementById("chords-volume"),
    rainToggle: document.getElementById("rain-toggle"),
    rainVolume: document.getElementById("rain-volume"),
    vinylToggle: document.getElementById("vinyl-toggle"),
    vinylVolume: document.getElementById("vinyl-volume"),
    chimeToggle: document.getElementById("chime-toggle"),
  };

  // --------------------------------------------------------------------------
  // Full Web Audio API Lo-Fi Engine (Drums + Rhodes Chords + Rain + Vinyl)
  // --------------------------------------------------------------------------
  class LofiAudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.drumsBus = null;
      this.chordsBus = null;
      this.noiseBuffer = null;

      // Ambient continuous layers
      this.rainNodes = null;
      this.rainGain = null;
      this.vinylNode = null;
      this.vinylGain = null;

      // Lookahead 76 BPM groove sequencer (16th-note grid, 4 bars = 64 steps)
      this.bpm = 76;
      this.stepIndex = 0;
      this.nextNoteTime = 0;
      this.schedulerId = null;

      // 4-bar jazzy lo-fi chord progression (Fmaj9 -> Em7 -> Dm9 -> Cmaj9)
      this.chords = [
        [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
        [164.81, 196.0, 246.94, 293.66, 392.0], // Em7
        [146.83, 174.61, 220.0, 261.63, 329.63], // Dm9
        [130.81, 164.81, 196.0, 246.94, 293.66], // Cmaj9
      ];
    }

    // Perceptual exponential curve so low slider values are gentle and controllable
    static rainGainCurve(volumePercent) {
      const norm = Math.max(0, Math.min(1, volumePercent / 100));
      return Math.pow(norm, 2.2) * 0.24;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = state.audio.masterEnabled ? 1 : 0;

        const masterWarmth = this.ctx.createBiquadFilter();
        masterWarmth.type = "lowpass";
        masterWarmth.frequency.value = 11500;

        this.masterGain.connect(masterWarmth);
        masterWarmth.connect(this.ctx.destination);

        this.drumsBus = this.ctx.createGain();
        this.drumsBus.gain.value = (state.audio.drumsVolume / 100) * 0.85;
        this.drumsBus.connect(this.masterGain);

        this.chordsBus = this.ctx.createGain();
        this.chordsBus.gain.value = (state.audio.chordsVolume / 100) * 0.55;
        this.chordsBus.connect(this.masterGain);

        const buf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buf;
      }

      if (this.ctx.state === "suspended") {
        this.ctx.resume();
      }
      return this.ctx;
    }

    setMasterEnabled(enabled) {
      if (!this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(enabled ? 1 : 0, now, 0.04);
    }

    setDrumsVolume(volumePercent) {
      if (!this.ctx || !this.drumsBus) return;
      const target = (volumePercent / 100) * 0.85;
      this.drumsBus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
    }

    setChordsVolume(volumePercent) {
      if (!this.ctx || !this.chordsBus) return;
      const target = (volumePercent / 100) * 0.55;
      this.chordsBus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
    }

    syncGrooveLoop() {
      const shouldRun = state.audio.drumsEnabled || state.audio.chordsEnabled;
      if (shouldRun && !this.schedulerId) {
        const ctx = this.ensureContext();
        if (!ctx) return;
        this.stepIndex = 0;
        this.nextNoteTime = ctx.currentTime + 0.06;
        this.schedulerId = setInterval(() => this.scheduleAhead(), 35);
      } else if (!shouldRun && this.schedulerId) {
        clearInterval(this.schedulerId);
        this.schedulerId = null;
      }
    }

    scheduleAhead() {
      if (!this.ctx) return;
      const lookahead = 0.14;
      const sixteenthSec = 60 / this.bpm / 4;

      while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
        const stepInBar = this.stepIndex % 16;
        const barIndex = Math.floor(this.stepIndex / 16) % 4;
        const swingOffset = stepInBar % 2 === 1 ? sixteenthSec * 0.18 : 0;
        const time = this.nextNoteTime + swingOffset;

        if (state.audio.drumsEnabled) {
          this.triggerDrumStep(stepInBar, barIndex, time);
        }

        if (state.audio.chordsEnabled) {
          if (stepInBar === 0) {
            this.triggerRhodesChord(this.chords[barIndex], time, sixteenthSec * 14.5, 1.0);
          } else if (stepInBar === 10 && (barIndex === 1 || barIndex === 3)) {
            this.triggerRhodesChord(this.chords[barIndex], time, sixteenthSec * 5.2, 0.45);
          }
        }

        this.nextNoteTime += sixteenthSec;
        this.stepIndex = (this.stepIndex + 1) % 64;
      }
    }

    triggerDrumStep(step, bar, time) {
      if (step === 0) {
        this.playKick(time, 1.0);
      } else if (step === 7 && bar % 2 === 0) {
        this.playKick(time, 0.52);
      } else if (step === 10) {
        this.playKick(time, 0.88);
      } else if (step === 15 && bar === 3) {
        this.playKick(time, 0.48);
      }

      if (step === 4 || step === 12) {
        this.playSnare(time + 0.01, step === 12 ? 0.92 : 0.84);
      }

      if (step % 2 === 0) {
        const accent = step % 4 === 0 ? 0.48 : 0.28;
        const isOpen = step === 14 && bar % 2 === 1;
        this.playHiHat(time, accent, isOpen);
      }
    }

    playKick(time, velocity) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = "sine";
      osc.frequency.setValueAtTime(118, time);
      osc.frequency.exponentialRampToValueAtTime(43, time + 0.09);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(220, time);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(0.68 * velocity, time + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.28);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.drumsBus);

      osc.start(time);
      osc.stop(time + 0.3);
    }

    playSnare(time, velocity) {
      const ctx = this.ctx;
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = "bandpass";
      bandpass.frequency.setValueAtTime(1650, time);
      bandpass.Q.value = 0.85;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.setValueAtTime(4200, time);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.0001, time);
      noiseGain.gain.linearRampToValueAtTime(0.32 * velocity, time + 0.005);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.17);

      noise.connect(bandpass);
      bandpass.connect(lowpass);
      lowpass.connect(noiseGain);
      noiseGain.connect(this.drumsBus);

      const body = ctx.createOscillator();
      body.type = "triangle";
      body.frequency.setValueAtTime(192, time);
      body.frequency.exponentialRampToValueAtTime(125, time + 0.07);

      const bodyGain = ctx.createGain();
      bodyGain.gain.setValueAtTime(0.0001, time);
      bodyGain.gain.linearRampToValueAtTime(0.24 * velocity, time + 0.004);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.1);

      body.connect(bodyGain);
      bodyGain.connect(this.drumsBus);

      noise.start(time);
      noise.stop(time + 0.19);
      body.start(time);
      body.stop(time + 0.12);
    }

    playHiHat(time, velocity, isOpen) {
      const ctx = this.ctx;
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const highpass = ctx.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.setValueAtTime(6200, time);

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.setValueAtTime(10500, time);

      const gain = ctx.createGain();
      const decay = isOpen ? 0.18 : 0.048;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(0.14 * velocity, time + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0008, time + decay);

      noise.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(gain);
      gain.connect(this.drumsBus);

      noise.start(time);
      noise.stop(time + decay + 0.02);
    }

    triggerRhodesChord(freqs, time, duration, velocity) {
      const ctx = this.ctx;
      const chordFilter = ctx.createBiquadFilter();
      chordFilter.type = "lowpass";
      chordFilter.frequency.setValueAtTime(1450, time);
      chordFilter.frequency.exponentialRampToValueAtTime(680, time + duration);

      const chordGain = ctx.createGain();
      chordGain.gain.setValueAtTime(0.0001, time);
      chordGain.gain.linearRampToValueAtTime(0.16 * velocity, time + 0.045);
      chordGain.gain.exponentialRampToValueAtTime(0.0009, time + duration);

      chordFilter.connect(chordGain);
      chordGain.connect(this.chordsBus);

      freqs.forEach((freq, i) => {
        const noteStart = time + i * 0.016;
        const osc = ctx.createOscillator();
        osc.type = i === 0 ? "sine" : "triangle";
        osc.frequency.setValueAtTime(freq, noteStart);
        osc.detune.setValueAtTime((Math.random() - 0.5) * 9, noteStart);

        const noteGain = ctx.createGain();
        noteGain.gain.value = i === 0 ? 0.45 : 0.24;

        osc.connect(noteGain);
        noteGain.connect(chordFilter);

        osc.start(noteStart);
        osc.stop(time + duration + 0.08);
      });
    }

    playChime() {
      if (!state.audio.masterEnabled) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const notes = [349.23, 440.0, 523.25, 659.25];

      notes.forEach((freq, idx) => {
        const start = now + idx * 0.14;
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);

        overtone.type = "triangle";
        overtone.frequency.setValueAtTime(freq * 2, start);

        const overtoneGain = ctx.createGain();
        overtoneGain.gain.value = 0.08;

        filter.type = "lowpass";
        filter.frequency.setValueAtTime(1800, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.14, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + 1.8);

        osc.connect(filter);
        overtone.connect(overtoneGain);
        overtoneGain.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);

        osc.start(start);
        overtone.start(start);
        osc.stop(start + 1.9);
        overtone.stop(start + 1.9);
      });
    }

    // Rebuilt Soft Rain: distinct stereo raindrop patter + steady fine rainfall + subtle light breeze
    startRain(volumePercent) {
      const ctx = this.ensureContext();
      if (!ctx || this.rainNodes) return;

      const sr = ctx.sampleRate;
      const busGain = ctx.createGain();
      const target = LofiAudioEngine.rainGainCurve(volumePercent);
      busGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      busGain.gain.linearRampToValueAtTime(target, ctx.currentTime + 0.45);
      busGain.connect(this.masterGain);

      // Layer 1: Fine steady rainfall sheet (bright, papery rain patter)
      const sheetLen = sr * 4;
      const sheetBuf = ctx.createBuffer(2, sheetLen, sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = sheetBuf.getChannelData(ch);
        let prev = 0;
        for (let i = 0; i < sheetLen; i++) {
          const w = Math.random() * 2 - 1;
          // Mildly softened white noise for natural rain hiss
          prev = prev * 0.35 + w * 0.65;
          d[i] = prev * 0.28;
        }
      }
      const sheetSrc = ctx.createBufferSource();
      sheetSrc.buffer = sheetBuf;
      sheetSrc.loop = true;

      const sheetHp = ctx.createBiquadFilter();
      sheetHp.type = "highpass";
      sheetHp.frequency.value = 1150;

      const sheetLp = ctx.createBiquadFilter();
      sheetLp.type = "lowpass";
      sheetLp.frequency.value = 5400;

      const sheetGain = ctx.createGain();
      sheetGain.gain.value = 0.46;

      sheetSrc.connect(sheetHp);
      sheetHp.connect(sheetLp);
      sheetLp.connect(sheetGain);
      sheetGain.connect(busGain);

      // Layer 2: Procedural stereo raindrop patter (hundreds of tiny organic drops)
      const dropLen = sr * 6;
      const dropBuf = ctx.createBuffer(2, dropLen, sr);
      const leftD = dropBuf.getChannelData(0);
      const rightD = dropBuf.getChannelData(1);

      const dropCount = 340;
      for (let n = 0; n < dropCount; n++) {
        const startIdx = Math.floor(Math.random() * (dropLen - 600));
        const dur = Math.floor(sr * (0.003 + Math.random() * 0.009));
        const amp = 0.14 + Math.random() * 0.42;
        const pan = Math.random(); // 0 = left, 1 = right
        const lWeight = Math.cos(pan * Math.PI * 0.5);
        const rWeight = Math.sin(pan * Math.PI * 0.5);

        // Quick damped micro-splash (filtered noise + faint water ping)
        const pingFreq = 1600 + Math.random() * 2600;
        for (let k = 0; k < dur; k++) {
          const env = Math.exp((-k / dur) * 5.2);
          const splash = (Math.random() * 2 - 1) * 0.72 + Math.sin((2 * Math.PI * pingFreq * k) / sr) * 0.28;
          const sample = splash * env * amp;
          leftD[startIdx + k] += sample * lWeight;
          rightD[startIdx + k] += sample * rWeight;
        }
      }

      const dropSrc = ctx.createBufferSource();
      dropSrc.buffer = dropBuf;
      dropSrc.loop = true;

      const dropBp = ctx.createBiquadFilter();
      dropBp.type = "bandpass";
      dropBp.frequency.value = 2850;
      dropBp.Q.value = 0.65;

      const dropGain = ctx.createGain();
      dropGain.gain.value = 0.85;

      dropSrc.connect(dropBp);
      dropBp.connect(dropGain);
      dropGain.connect(busGain);

      // Layer 3: Subtle light evening breeze (very gentle low-mid air underneath)
      const breezeLen = sr * 5;
      const breezeBuf = ctx.createBuffer(2, breezeLen, sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = breezeBuf.getChannelData(ch);
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < breezeLen; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + w * 0.03;
          b1 = 0.985 * b1 + w * 0.06;
          b2 = 0.95 * b2 + w * 0.08;
          d[i] = (b0 + b1 + b2) * 0.35;
        }
      }

      const breezeSrc = ctx.createBufferSource();
      breezeSrc.buffer = breezeBuf;
      breezeSrc.loop = true;

      const breezeBp = ctx.createBiquadFilter();
      breezeBp.type = "bandpass";
      breezeBp.frequency.value = 380;
      breezeBp.Q.value = 0.8;

      const breezeLfo = ctx.createOscillator();
      const breezeLfoGain = ctx.createGain();
      breezeLfo.frequency.value = 0.08;
      breezeLfoGain.gain.value = 45;
      breezeLfo.connect(breezeLfoGain);
      breezeLfoGain.connect(breezeBp.frequency);

      const breezeGain = ctx.createGain();
      breezeGain.gain.value = 0.22;

      breezeSrc.connect(breezeBp);
      breezeBp.connect(breezeGain);
      breezeGain.connect(busGain);

      sheetSrc.start();
      dropSrc.start();
      breezeSrc.start();
      breezeLfo.start();

      this.rainNodes = { sheetSrc, dropSrc, breezeSrc, breezeLfo };
      this.rainGain = busGain;
    }

    setRainVolume(volumePercent) {
      if (!this.ctx || !this.rainGain) return;
      const target = LofiAudioEngine.rainGainCurve(volumePercent);
      this.rainGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    }

    stopRain() {
      if (!this.rainNodes || !this.ctx || !this.rainGain) return;
      const { sheetSrc, dropSrc, breezeSrc, breezeLfo } = this.rainNodes;
      const gain = this.rainGain;
      const now = this.ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.0001, now, 0.08);
      setTimeout(() => {
        try {
          sheetSrc.stop();
          dropSrc.stop();
          breezeSrc.stop();
          breezeLfo.stop();
        } catch {}
      }, 280);
      this.rainNodes = null;
      this.rainGain = null;
    }

    startVinyl(volumePercent) {
      const ctx = this.ensureContext();
      if (!ctx || this.vinylNode) return;

      const bufferSize = ctx.sampleRate * 5;
      const buffer = ctx.createBuffer(2, bufferSize, ctx.sampleRate);

      for (let ch = 0; ch < 2; ch++) {
        const data = buffer.getChannelData(ch);
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.04 * white) / 1.04;
          let sample = lastOut * 0.14 + white * 0.008;

          const r = Math.random();
          if (r > 0.99945) {
            sample += (Math.random() * 0.6 + 0.2) * (Math.random() > 0.5 ? 1 : -1);
          } else if (r > 0.9986) {
            sample += Math.random() * 0.16 * (Math.random() > 0.5 ? 1 : -1);
          }
          data[i] = sample;
        }
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = "bandpass";
      bandpass.frequency.value = 1850;
      bandpass.Q.value = 0.7;

      const warmth = ctx.createBiquadFilter();
      warmth.type = "lowshelf";
      warmth.frequency.value = 320;
      warmth.gain.value = 6;

      const gain = ctx.createGain();
      const target = (volumePercent / 100) * 0.42;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(target, ctx.currentTime + 0.35);

      source.connect(bandpass);
      bandpass.connect(warmth);
      warmth.connect(gain);
      gain.connect(this.masterGain);

      source.start();
      this.vinylNode = source;
      this.vinylGain = gain;
    }

    setVinylVolume(volumePercent) {
      if (!this.ctx || !this.vinylGain) return;
      const target = (volumePercent / 100) * 0.42;
      this.vinylGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    }

    stopVinyl() {
      if (!this.vinylNode || !this.ctx || !this.vinylGain) return;
      const source = this.vinylNode;
      const gain = this.vinylGain;
      const now = this.ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.0001, now, 0.08);
      setTimeout(() => {
        try {
          source.stop();
        } catch {}
      }, 280);
      this.vinylNode = null;
      this.vinylGain = null;
    }
  }

  const audioEngine = new LofiAudioEngine();

  // --------------------------------------------------------------------------
  // View Modes (Normal / Glass / Zen)
  // --------------------------------------------------------------------------
  function applyViewMode(mode) {
    state.viewMode = mode;
    dom.html.setAttribute("data-view", mode);
    dom.glassModeBtn.setAttribute("aria-pressed", String(mode === "glass"));
    dom.zenModeBtn.setAttribute("aria-pressed", String(mode === "zen"));
    persistState();
  }

  function toggleViewMode(targetMode) {
    applyViewMode(state.viewMode === targetMode ? "normal" : targetMode);
  }

  // --------------------------------------------------------------------------
  // Timer Logic
  // --------------------------------------------------------------------------
  function formatTime(totalSeconds) {
    const safe = Math.max(0, Math.ceil(totalSeconds));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function renderTimer() {
    const formatted = formatTime(state.remainingSec);
    const themeTitle = THEME_META[state.theme].title;
    dom.timerDisplay.textContent = formatted;
    dom.zenDigits.textContent = formatted;
    dom.zenModeLabel.textContent = MODE_LABELS[state.mode];
    document.title = `${formatted} · ${MODE_LABELS[state.mode]} | ${themeTitle}`;

    const progress = state.totalSec > 0 ? 1 - state.remainingSec / state.totalSec : 0;
    const clamped = Math.min(1, Math.max(0, progress));
    dom.ringProgress.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
    dom.ringProgress.style.strokeDashoffset = `${RING_CIRCUMFERENCE * clamped}`;

    if (state.isRunning) {
      dom.timerStatus.textContent =
        state.mode === "focus"
          ? "In focus"
          : state.mode === "shortBreak"
          ? "Taking a breather"
          : "Unwinding on long break";
    } else if (state.remainingSec < state.totalSec && state.remainingSec > 0) {
      dom.timerStatus.textContent = "Paused";
    } else {
      dom.timerStatus.textContent =
        state.mode === "focus"
          ? "Ready to focus"
          : state.mode === "shortBreak"
          ? "Short break ready"
          : "Long break ready";
    }

    if (state.isRunning) {
      dom.startPauseBtn.textContent = "Pause";
      dom.zenPlayBtn.textContent = "Pause";
    } else if (state.remainingSec < state.totalSec && state.remainingSec > 0) {
      dom.startPauseBtn.textContent = "Resume";
      dom.zenPlayBtn.textContent = "Resume";
    } else {
      dom.startPauseBtn.textContent =
        state.mode === "focus" ? "Start focus" : "Start break";
      dom.zenPlayBtn.textContent = "Start";
    }

    dom.modeTabs.forEach((tab) => {
      const active = tab.dataset.mode === state.mode;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });

    dom.roundDots.forEach((dot, idx) => {
      const roundNum = idx + 1;
      const isDone = roundNum <= state.completedRounds;
      const isCurrent =
        state.mode === "focus" && roundNum === state.round && !isDone;
      dot.classList.toggle("is-done", isDone);
      dot.classList.toggle("is-current", isCurrent);
    });

    dom.roundCaption.textContent =
      state.mode === "longBreak"
        ? "4 of 4 complete"
        : `Round ${state.round} of 4`;
  }

  function stopInterval() {
    if (state.intervalId) {
      clearInterval(state.intervalId);
      state.intervalId = null;
    }
    state.isRunning = false;
    state.endTimestamp = null;
  }

  function setMode(mode, { resetRounds = false } = {}) {
    stopInterval();
    state.mode = mode;
    if (resetRounds) {
      state.round = 1;
      state.completedRounds = 0;
    }
    const mins = state.durations[mode];
    state.totalSec = mins * 60;
    state.remainingSec = state.totalSec;
    renderTimer();
  }

  function startTimer() {
    if (state.isRunning) return;
    audioEngine.ensureContext();
    state.isRunning = true;
    state.endTimestamp = Date.now() + state.remainingSec * 1000;

    state.intervalId = setInterval(() => {
      const diff = (state.endTimestamp - Date.now()) / 1000;
      if (diff <= 0) {
        state.remainingSec = 0;
        renderTimer();
        handleSessionComplete();
      } else {
        state.remainingSec = diff;
        renderTimer();
      }
    }, 200);

    renderTimer();
  }

  function pauseTimer() {
    if (!state.isRunning) return;
    state.remainingSec = Math.max(0, (state.endTimestamp - Date.now()) / 1000);
    stopInterval();
    renderTimer();
  }

  function resetTimer() {
    stopInterval();
    state.totalSec = state.durations[state.mode] * 60;
    state.remainingSec = state.totalSec;
    renderTimer();
  }

  function advanceToNextPhase(autoStartIfEnabled) {
    if (state.mode === "focus") {
      state.completedRounds = Math.min(4, state.completedRounds + 1);
      if (state.completedRounds >= 4) {
        setMode("longBreak");
      } else {
        state.round = state.completedRounds + 1;
        setMode("shortBreak");
      }
    } else if (state.mode === "longBreak") {
      setMode("focus", { resetRounds: true });
    } else {
      setMode("focus");
    }

    if (autoStartIfEnabled && state.autoStart) {
      startTimer();
    }
  }

  function handleSessionComplete() {
    stopInterval();
    if (state.audio.chimeEnabled) {
      audioEngine.playChime();
    }
    advanceToNextPhase(true);
  }

  // --------------------------------------------------------------------------
  // Duration Settings & Quick Notes
  // --------------------------------------------------------------------------
  function renderDurations() {
    dom.inputFocus.value = state.durations.focus;
    dom.inputShort.value = state.durations.shortBreak;
    dom.inputLong.value = state.durations.longBreak;
    dom.autoStartToggle.checked = state.autoStart;
    dom.durationsSummary.textContent = `${state.durations.focus} / ${state.durations.shortBreak} / ${state.durations.longBreak} min`;
  }

  function updateDuration(key, rawValue, min, max) {
    const parsed = parseInt(rawValue, 10);
    if (Number.isNaN(parsed)) return;
    const clamped = Math.min(max, Math.max(min, parsed));
    state.durations[key] = clamped;
    renderDurations();
    if (state.mode === key && !state.isRunning) {
      state.totalSec = clamped * 60;
      state.remainingSec = state.totalSec;
      renderTimer();
    }
    persistState();
  }

  function renderNotes() {
    dom.notesInput.value = state.notes;
    const hasText = state.notes.trim().length > 0;
    dom.clearNotesBtn.hidden = !hasText;
    dom.notesStatus.textContent = hasText ? "Saved locally" : "Scratchpad";
  }

  // --------------------------------------------------------------------------
  // Task List
  // --------------------------------------------------------------------------
  function renderPinnedTaskPreview() {
    const pinned = state.tasks.find((t) => t.id === state.pinnedTaskId);
    if (pinned) {
      dom.activeTaskPreview.textContent = pinned.text;
      dom.activeTaskPreview.classList.add("has-task");
    } else {
      dom.activeTaskPreview.textContent = "Select a task to pin it here";
      dom.activeTaskPreview.classList.remove("has-task");
    }
  }

  function renderTasks() {
    const remaining = state.tasks.filter((t) => !t.done).length;
    const completed = state.tasks.length - remaining;
    dom.taskCounter.textContent = `${remaining} left`;
    dom.clearDoneBtn.hidden = completed === 0;

    dom.taskList.innerHTML = "";

    if (state.tasks.length === 0) {
      const empty = document.createElement("li");
      empty.className = "task-empty";
      empty.textContent = "No focus tasks yet. Add one above.";
      dom.taskList.appendChild(empty);
      renderPinnedTaskPreview();
      return;
    }

    state.tasks.forEach((task) => {
      const li = document.createElement("li");
      li.className = "task-item";
      if (task.done) li.classList.add("is-done");
      if (task.id === state.pinnedTaskId) li.classList.add("is-pinned");
      li.dataset.taskId = task.id;

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "task-checkbox";
      checkbox.checked = task.done;
      checkbox.setAttribute("aria-label", `Mark "${task.text}" complete`);
      checkbox.addEventListener("change", () => toggleTaskDone(task.id));

      const labelBtn = document.createElement("button");
      labelBtn.type = "button";
      labelBtn.className = "task-label";
      labelBtn.textContent = task.text;
      labelBtn.title = "Pin task to timer";
      labelBtn.addEventListener("click", () => togglePinTask(task.id));

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "task-delete";
      delBtn.setAttribute("aria-label", `Delete "${task.text}"`);
      delBtn.innerHTML =
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
      delBtn.addEventListener("click", () => deleteTask(task.id));

      li.append(checkbox, labelBtn, delBtn);
      dom.taskList.appendChild(li);
    });

    renderPinnedTaskPreview();
  }

  function addTask(text) {
    const trimmed = text.trim();
    if (!trimmed) return;
    const newTask = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: trimmed,
      done: false,
    };
    state.tasks.unshift(newTask);
    if (!state.pinnedTaskId) {
      state.pinnedTaskId = newTask.id;
    }
    persistState();
    renderTasks();
  }

  function toggleTaskDone(id) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    task.done = !task.done;
    persistState();
    renderTasks();
  }

  function togglePinTask(id) {
    state.pinnedTaskId = state.pinnedTaskId === id ? null : id;
    persistState();
    renderTasks();
  }

  function deleteTask(id) {
    state.tasks = state.tasks.filter((t) => t.id !== id);
    if (state.pinnedTaskId === id) {
      state.pinnedTaskId = null;
    }
    persistState();
    renderTasks();
  }

  function clearCompletedTasks() {
    state.tasks = state.tasks.filter((t) => !t.done);
    if (state.pinnedTaskId && !state.tasks.some((t) => t.id === state.pinnedTaskId)) {
      state.pinnedTaskId = null;
    }
    persistState();
    renderTasks();
  }

  // --------------------------------------------------------------------------
  // Theme, Scene Artwork & Audio UI Binding
  // --------------------------------------------------------------------------
  function applyTheme(theme) {
    if (!THEME_META[theme]) return;
    state.theme = theme;
    dom.html.setAttribute("data-theme", theme);

    dom.brandTitle.textContent = THEME_META[theme].title;
    dom.brandSubtitle.textContent = THEME_META[theme].subtitle;

    dom.sceneLayers.forEach((layer) => {
      layer.classList.toggle("is-visible", layer.dataset.scene === theme);
    });

    dom.themeInputs.forEach((input) => {
      input.checked = input.value === theme;
    });

    renderTimer();
    persistState();
  }

  function isAnyStemPlaying() {
    return (
      state.audio.drumsEnabled ||
      state.audio.chordsEnabled ||
      state.audio.rainEnabled ||
      state.audio.vinylEnabled
    );
  }

  function renderAudioUI() {
    dom.masterSoundBtn.setAttribute("aria-pressed", String(state.audio.masterEnabled));
    dom.masterSoundLabel.textContent = state.audio.masterEnabled ? "Sound on" : "Muted";
    dom.drumsToggle.checked = state.audio.drumsEnabled;
    dom.chordsToggle.checked = state.audio.chordsEnabled;
    dom.rainToggle.checked = state.audio.rainEnabled;
    dom.vinylToggle.checked = state.audio.vinylEnabled;
    dom.chimeToggle.checked = state.audio.chimeEnabled;

    dom.drumsVolume.value = state.audio.drumsVolume;
    dom.chordsVolume.value = state.audio.chordsVolume;
    dom.rainVolume.value = state.audio.rainVolume;
    dom.vinylVolume.value = state.audio.vinylVolume;

    const playing = isAnyStemPlaying();
    dom.playMixBtn.textContent = playing ? "Stop mix" : "Play full mix";
    dom.playMixBtn.classList.toggle("is-playing", playing);
  }

  function toggleFullMix() {
    if (isAnyStemPlaying()) {
      state.audio.drumsEnabled = false;
      state.audio.chordsEnabled = false;
      state.audio.rainEnabled = false;
      state.audio.vinylEnabled = false;
      audioEngine.syncGrooveLoop();
      audioEngine.stopRain();
      audioEngine.stopVinyl();
    } else {
      if (!state.audio.masterEnabled) {
        state.audio.masterEnabled = true;
        audioEngine.setMasterEnabled(true);
      }
      state.audio.drumsEnabled = true;
      state.audio.chordsEnabled = true;
      state.audio.rainEnabled = true;
      state.audio.vinylEnabled = true;
      audioEngine.ensureContext();
      audioEngine.setDrumsVolume(state.audio.drumsVolume);
      audioEngine.setChordsVolume(state.audio.chordsVolume);
      audioEngine.syncGrooveLoop();
      audioEngine.startRain(state.audio.rainVolume);
      audioEngine.startVinyl(state.audio.vinylVolume);
    }
    renderAudioUI();
    persistState();
  }

  // --------------------------------------------------------------------------
  // Event Listeners
  // --------------------------------------------------------------------------
  dom.glassModeBtn.addEventListener("click", () => toggleViewMode("glass"));
  dom.zenModeBtn.addEventListener("click", () => toggleViewMode("zen"));
  dom.zenExitBtn.addEventListener("click", () => applyViewMode("normal"));
  dom.zenPlayBtn.addEventListener("click", () => {
    state.isRunning ? pauseTimer() : startTimer();
  });

  dom.themeInputs.forEach((input) => {
    input.addEventListener("change", (e) => applyTheme(e.target.value));
  });

  dom.masterSoundBtn.addEventListener("click", () => {
    state.audio.masterEnabled = !state.audio.masterEnabled;
    audioEngine.setMasterEnabled(state.audio.masterEnabled);
    renderAudioUI();
    persistState();
  });

  dom.modeTabs.forEach((tab) => {
    tab.addEventListener("click", () => setMode(tab.dataset.mode));
  });

  dom.startPauseBtn.addEventListener("click", () => {
    state.isRunning ? pauseTimer() : startTimer();
  });

  dom.resetBtn.addEventListener("click", resetTimer);
  dom.skipBtn.addEventListener("click", () => advanceToNextPhase(false));

  dom.inputFocus.addEventListener("change", (e) =>
    updateDuration("focus", e.target.value, 1, 120)
  );
  dom.inputShort.addEventListener("change", (e) =>
    updateDuration("shortBreak", e.target.value, 1, 60)
  );
  dom.inputLong.addEventListener("change", (e) =>
    updateDuration("longBreak", e.target.value, 1, 90)
  );

  dom.autoStartToggle.addEventListener("change", (e) => {
    state.autoStart = e.target.checked;
    persistState();
  });

  dom.resetDefaultsBtn.addEventListener("click", () => {
    state.durations = { ...DEFAULT_DURATIONS };
    state.autoStart = false;
    renderDurations();
    if (!state.isRunning) resetTimer();
    persistState();
  });

  dom.notesInput.addEventListener("input", (e) => {
    state.notes = e.target.value;
    dom.clearNotesBtn.hidden = state.notes.trim().length === 0;
    dom.notesStatus.textContent = "Saved locally";
    persistState();
  });

  dom.clearNotesBtn.addEventListener("click", () => {
    state.notes = "";
    renderNotes();
    persistState();
    dom.notesInput.focus();
  });

  dom.taskForm.addEventListener("submit", (e) => {
    e.preventDefault();
    addTask(dom.taskInput.value);
    dom.taskInput.value = "";
    dom.taskInput.focus();
  });

  dom.clearDoneBtn.addEventListener("click", clearCompletedTasks);
  dom.playMixBtn.addEventListener("click", toggleFullMix);

  dom.testChimeBtn.addEventListener("click", () => {
    if (!state.audio.masterEnabled) {
      state.audio.masterEnabled = true;
      audioEngine.setMasterEnabled(true);
      renderAudioUI();
      persistState();
    }
    audioEngine.playChime();
  });

  dom.drumsToggle.addEventListener("change", (e) => {
    state.audio.drumsEnabled = e.target.checked;
    audioEngine.syncGrooveLoop();
    renderAudioUI();
  });

  dom.drumsVolume.addEventListener("input", (e) => {
    state.audio.drumsVolume = Number(e.target.value);
    audioEngine.setDrumsVolume(state.audio.drumsVolume);
    persistState();
  });

  dom.chordsToggle.addEventListener("change", (e) => {
    state.audio.chordsEnabled = e.target.checked;
    audioEngine.syncGrooveLoop();
    renderAudioUI();
  });

  dom.chordsVolume.addEventListener("input", (e) => {
    state.audio.chordsVolume = Number(e.target.value);
    audioEngine.setChordsVolume(state.audio.chordsVolume);
    persistState();
  });

  dom.rainToggle.addEventListener("change", (e) => {
    state.audio.rainEnabled = e.target.checked;
    if (state.audio.rainEnabled) {
      audioEngine.startRain(state.audio.rainVolume);
    } else {
      audioEngine.stopRain();
    }
    renderAudioUI();
  });

  dom.rainVolume.addEventListener("input", (e) => {
    state.audio.rainVolume = Number(e.target.value);
    audioEngine.setRainVolume(state.audio.rainVolume);
    persistState();
  });

  dom.vinylToggle.addEventListener("change", (e) => {
    state.audio.vinylEnabled = e.target.checked;
    if (state.audio.vinylEnabled) {
      audioEngine.startVinyl(state.audio.vinylVolume);
    } else {
      audioEngine.stopVinyl();
    }
    renderAudioUI();
  });

  dom.vinylVolume.addEventListener("input", (e) => {
    state.audio.vinylVolume = Number(e.target.value);
    audioEngine.setVinylVolume(state.audio.vinylVolume);
    persistState();
  });

  dom.chimeToggle.addEventListener("change", (e) => {
    state.audio.chimeEnabled = e.target.checked;
    persistState();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.viewMode === "zen") {
      applyViewMode("normal");
      return;
    }
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (e.code === "Space") {
      e.preventDefault();
      state.isRunning ? pauseTimer() : startTimer();
    } else if (e.key === "r" || e.key === "R") {
      resetTimer();
    }
  });

  // --------------------------------------------------------------------------
  // Initial Render
  // --------------------------------------------------------------------------
  applyTheme(state.theme);
  applyViewMode(state.viewMode);
  renderDurations();
  renderNotes();
  renderTasks();
  renderAudioUI();
  renderTimer();
})();
