// audio.js — procedural sound, made with WebAudio and nothing else.
// No audio files ship with the game; every sound is synthesised when it is
// needed, and nothing starts until the player first presses a key or clicks.
export function createSoundBank() {
  return {
    context: null,
    master: null,
    muted: false,
    thrustNodes: null,
  };
}

function ensureContext(bank) {
  if (bank.context) return bank.context;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return null;
  bank.context = new AudioContext();
  bank.master = bank.context.createGain();
  bank.master.gain.value = 0.5;
  bank.master.connect(bank.context.destination);
  return bank.context;
}

// Call on the first user gesture: browsers need one before audio may start.
export function unlockAudio(bank) {
  const ctx = ensureContext(bank);
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

function blip(bank, frequency, duration, type, volume, when = 0) {
  const ctx = ensureContext(bank);
  if (!ctx || bank.muted) return;
  const start = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  osc.connect(gain);
  gain.connect(bank.master);
  osc.start(start);
  osc.stop(start + duration + 0.05);
}

// A rising two-note blip when a scan locks on.
export function playScanLock(bank) {
  blip(bank, 660, 0.12, 'sine', 0.18);
  blip(bank, 990, 0.16, 'sine', 0.18, 0.09);
}

// A small arpeggio when a discovery lands.
export function playDiscovery(bank) {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((frequency, i) => blip(bank, frequency, 0.35, 'triangle', 0.2, i * 0.09));
}

// A low thud when the hull takes a hit.
export function playDamage(bank) {
  const ctx = ensureContext(bank);
  if (!ctx || bank.muted) return;
  const duration = 0.18;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * duration, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 320;
  const gain = ctx.createGain();
  gain.gain.value = 0.5;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(bank.master);
  source.start();
}

// A soft chime when the mission is complete.
export function playVictory(bank) {
  const notes = [392, 523.25, 659.25, 783.99, 1046.5];
  notes.forEach((frequency, i) => blip(bank, frequency, 0.5, 'sine', 0.16, i * 0.12));
}

// A low drone when the mission is lost.
export function playDefeat(bank) {
  blip(bank, 220, 0.6, 'sawtooth', 0.14);
  blip(bank, 164.81, 0.9, 'sawtooth', 0.14, 0.25);
}

// Continuous thrust hum, tied to the throttle. Call every frame.
export function updateThrustHum(bank, thrusting, power) {
  const ctx = ensureContext(bank);
  if (!ctx) return;
  if (bank.muted) {
    if (bank.thrustNodes) {
      bank.thrustNodes.gain.gain.value = 0;
    }
    return;
  }
  if (!bank.thrustNodes) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 70;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(bank.master);
    osc.start();
    bank.thrustNodes = { osc, filter, gain };
  }
  const target = thrusting ? 0.06 + 0.1 * power : 0;
  bank.thrustNodes.gain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  bank.thrustNodes.osc.frequency.setTargetAtTime(60 + 50 * power, ctx.currentTime, 0.1);
}

export function setMuted(bank, muted) {
  bank.muted = muted;
  if (bank.master) bank.master.gain.value = muted ? 0 : 0.5;
}
