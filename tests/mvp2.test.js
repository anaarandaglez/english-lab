import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { hashAccessCode, normaliseCode } from '../src/lib/access-code.js';
import { sanitise, DEFAULTS } from '../src/lib/settings.js';
import { createOutbox, localCopy } from '../src/lib/outbox.js';
import { shape } from '../src/data/content-source.js';

beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), key: (i) => [...store.keys()][i] };
  Object.defineProperty(globalThis.localStorage, 'length', { get: () => store.size });
});

describe('access code', () => {
  it('matches the server hash (SHA-256 of the trimmed, lower-case code)', async () => {
    expect(normaliseCode('  Tea-Time 42 ')).toBe('tea-time 42');
    expect(await hashAccessCode('  Tea-Time 42 ')).toBe(createHash('sha256').update('tea-time 42').digest('hex'));
  });
});

describe('settings', () => {
  it('keeps only values the database accepts', () => {
    expect(sanitise({ daily_minutes: -5, theme: 'neon', interests: ['music', 'hacking', 'music'], audio_rate: 9, text_size: 'huge' }))
      .toEqual({ ...DEFAULTS, interests: ['music'] });
    expect(sanitise({ daily_minutes: '15', theme: 'dark', audio_rate: 0.75, voice_accent: 'us', notifications_enabled: true }))
      .toMatchObject({ daily_minutes: 15, theme: 'dark', audio_rate: 0.75, voice_accent: 'us', notifications_enabled: true });
    // Old options move to the closest current one; the default is 20.
    expect([10, 15, 20, 25, 30, 45].map((m) => sanitise({ daily_minutes: m }).daily_minutes)).toEqual([10, 15, 20, 30, 30, 30]);
    expect(sanitise({}).daily_minutes).toBe(20);
  });
});

describe('local copy and change queue', () => {
  it('keeps changes until the server confirms them', async () => {
    let online = false; const sent = [];
    const box = createOutbox('u1', async (c) => { if (!online) return false; sent.push(c.row); return true; });
    box.enqueue({ table: 'settings', match: 'u1', row: { daily_minutes: 10 } });
    box.enqueue({ table: 'settings', match: 'u1', row: { daily_minutes: 45 } }); // replaces the older change
    expect(await box.flush()).toBe(1);
    expect(box.pending()).toBe(1);
    online = true;
    expect(await box.flush()).toBe(0);
    expect(sent).toEqual([{ daily_minutes: 45 }]);
  });
  it('keeps working after flushing an empty queue', async () => {
    const sent = [];
    const box = createOutbox('u3', async (c) => { sent.push(c.row); return true; });
    expect(await box.flush()).toBe(0);
    box.enqueue({ table: 'settings', match: 'u3', row: { theme: 'dark' } });
    expect(await box.flush()).toBe(0);
    expect(sent).toEqual([{ theme: 'dark' }]);
  });
  it('survives a failed request without losing the change', async () => {
    const box = createOutbox('u2', async () => { throw new Error('network'); });
    box.enqueue({ table: 'profiles', match: 'u2', row: { display_name: 'Ana' } });
    expect(await box.flush()).toBe(1);
  });
  it('clears one person\'s local data on sign-out only', () => {
    localCopy.set('a', 'settings', { x: 1 }); localCopy.set('b', 'settings', { x: 2 });
    localCopy.clearUser('a');
    expect(localCopy.get('a', 'settings', null)).toBeNull();
    expect(localCopy.get('b', 'settings', null)).toEqual({ x: 2 });
  });
});

describe('course structure from the server', () => {
  it('builds levels, modules and units with the approved illustration paths', () => {
    const s = shape([{ code: 'A1', position: 1 }], [{ code: 'A1.M00', level_code: 'A1', number: 0, title: 'Starter', character: 'alex', position: 1 }],
      [{ code: 'A1.M00.U2', module_code: 'A1.M00', number: 2, title: 'Unit two' }, { code: 'A1.M00.U1', module_code: 'A1.M00', number: 1, title: 'Unit one' }]);
    expect(s.levels[0].modules[0].units.map((u) => u.code)).toEqual(['A1.M00.U1', 'A1.M00.U2']);
    expect(s.units.get('A1.M00.U1')).toMatchObject({ level: 'A1', module: 'A1.M00', illustration: 'units/A1.M00.U1.svg' });
  });
});

describe('public repository', () => {
  it('does not contain the course content', () => {
    const files = readFileSync('.gitignore', 'utf8');
    expect(() => readFileSync('content/syllabus.json')).toThrow();
    expect(files).toContain('.env');
  });
});
