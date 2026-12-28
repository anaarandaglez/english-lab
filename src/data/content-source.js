// Course content comes from Supabase and is readable only with a session (RLS: authenticated).
// Nothing of the course is bundled into the public app. Cached per session in memory only.
import { supabase } from '../lib/supabase.js';

let cache = null;

const lessons = new Map();
const audioUrls = new Map(); // key -> object URL of the MP3 (memory only, gone when the session ends)
export function clearContentCache() {
  cache = null; lessons.clear();
  audioUrls.forEach((u) => Promise.resolve(u).then((url) => url && URL.revokeObjectURL(url)).catch(() => {}));
  audioUrls.clear();
}

// One lesson audio file, read with the session like the rest of the content.
export function loadAudio(key) {
  if (!audioUrls.has(key)) {
    const p = (async () => {
      const { data, error } = await supabase.schema('content').from('audio').select('data_b64').eq('key', key);
      if (error || !data?.[0]) throw error || new Error('audio not found');
      const bin = atob(data[0].data_b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
    })();
    p.catch(() => audioUrls.delete(key));
    audioUrls.set(key, p);
  }
  return audioUrls.get(key);
}

// The lesson of one unit, or null if it is not written yet.
export async function loadLesson(unitCode) {
  if (lessons.has(unitCode)) return lessons.get(unitCode);
  const { data, error } = await supabase.schema('content').from('lessons').select('unit_code, version, body, sources').eq('unit_code', unitCode);
  if (error) throw error;
  const row = data?.[0];
  const lesson = row ? { ...row.body, unit_code: row.unit_code, version: row.version, sources: row.sources || [] } : null;
  lessons.set(unitCode, lesson);
  return lesson;
}

export async function loadSyllabus() {
  if (cache) return cache;
  const content = supabase.schema('content');
  const [l, m, u] = await Promise.all([
    content.from('levels').select('code, position').order('position'),
    content.from('modules').select('code, level_code, number, title, character, position').order('position'),
    content.from('units').select('code, module_code, number, title').order('number'),
  ]);
  const error = l.error || m.error || u.error;
  if (error) throw error;
  cache = shape(l.data, m.data, u.data);
  return cache;
}

// Same shape the screens used in MVP 1; illustration paths follow the approved file names.
export function shape(levelRows, moduleRows, unitRows) {
  const modules = new Map();
  const units = new Map();
  const levels = levelRows.map((lv) => ({ code: lv.code, illustration: `levels/${lv.code}.svg`, modules: [] }));
  const byLevel = new Map(levels.map((lv) => [lv.code, lv]));
  for (const row of moduleRows) {
    const mod = { code: row.code, number: row.number, title: row.title, character: row.character, illustration: `modules/${row.code}.svg`, units: [], level: row.level_code };
    byLevel.get(row.level_code)?.modules.push(mod);
    modules.set(mod.code, mod);
  }
  for (const row of unitRows) {
    const mod = modules.get(row.module_code);
    if (!mod) continue;
    const unit = { code: row.code, number: row.number, title: row.title, illustration: `units/${row.code}.svg`, module: mod.code, level: mod.level };
    mod.units.push(unit);
    units.set(unit.code, unit);
  }
  for (const mod of modules.values()) mod.units.sort((a, b) => a.number - b.number);
  return { levels, modules, units };
}
