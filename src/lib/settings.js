// Personal settings: defaults, validation (mirrors the database checks) and how they apply.
export const INTERESTS = [
  ['fashion', 'Moda'], ['marketing', 'Marketing'], ['culture', 'Cultura'], ['music', 'Música'],
  ['technology', 'Tecnología'], ['travel', 'Viajes'], ['current_affairs', 'Actualidad'],
];

export const DEFAULTS = Object.freeze({
  daily_minutes: 25, interests: [], theme: 'system', text_size: 'normal',
  audio_rate: 1, voice_accent: 'uk', notifications_enabled: false,
});

const SCALE = { normal: 1, large: 1.125, larger: 1.25 };

export function sanitise(input = {}) {
  const s = { ...DEFAULTS };
  if ([10, 25, 45].includes(Number(input.daily_minutes))) s.daily_minutes = Number(input.daily_minutes);
  if (Array.isArray(input.interests)) s.interests = [...new Set(input.interests.filter((i) => INTERESTS.some(([k]) => k === i)))];
  if (['system', 'light', 'dark'].includes(input.theme)) s.theme = input.theme;
  if (SCALE[input.text_size]) s.text_size = input.text_size;
  const rate = Number(input.audio_rate);
  if (rate >= 0.5 && rate <= 1.5) s.audio_rate = Math.round(rate * 100) / 100;
  if (['uk', 'us'].includes(input.voice_accent)) s.voice_accent = input.voice_accent;
  s.notifications_enabled = input.notifications_enabled === true;
  return s;
}

export function applySettings(s) {
  const root = document.documentElement;
  if (s.theme === 'system') delete root.dataset.theme; else root.dataset.theme = s.theme;
  root.style.setProperty('--text-scale', SCALE[s.text_size] || 1);
}
