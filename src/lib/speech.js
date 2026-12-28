// Audio with the voices already installed on the device (Web Speech API): free, no external service.
// The course is British English: with the default setting only an en-GB voice is used. If the
// device has none, the lesson says so instead of falling back to another accent.
import { current } from './account.js';

const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
let voices = [];
const listeners = new Set();

function refresh() {
  voices = synth ? synth.getVoices() : [];
  listeners.forEach((fn) => fn());
}
if (synth) {
  refresh();
  synth.addEventListener?.('voiceschanged', refresh);
}

export const onVoicesChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const speechSupported = () => Boolean(synth && typeof window.SpeechSynthesisUtterance === 'function');

const LANG = { uk: 'en-GB', us: 'en-US' };
const normal = (lang) => String(lang || '').replace('_', '-').toLowerCase();

// The voice for the accent chosen in Ajustes (British by default). Never another accent.
export function pickVoice() {
  const want = LANG[current().settings?.voice_accent] || 'en-GB';
  const matches = voices.filter((v) => normal(v.lang) === want.toLowerCase());
  return matches.find((v) => v.localService) || matches[0] || null;
}
export const wantedAccent = () => (current().settings?.voice_accent === 'us' ? 'estadounidense' : 'británica');
// Voices can arrive a moment after the page loads; until then we do not know.
export const voicesKnown = () => voices.length > 0;

export function speak(text, { slow = false } = {}) {
  const voice = pickVoice();
  if (!speechSupported() || !voice) return false;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.lang = voice.lang;
  const base = Number(current().settings?.audio_rate) || 1;
  u.rate = Math.max(0.3, Math.min(1.5, slow ? base * 0.6 : base));
  synth.speak(u);
  return true;
}
