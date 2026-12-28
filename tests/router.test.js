import { describe, it, expect, beforeEach } from 'vitest';
import { currentRoute } from '../src/router.js';

const at = (hash) => { globalThis.location = { hash }; return currentRoute(); };

describe('router', () => {
  beforeEach(() => { globalThis.location = { hash: '' }; });
  it('opens Today by default', () => expect(at('')).toEqual({ name: 'today' }));
  it('reads levels, modules and units', () => {
    expect(at('#/path/B2')).toEqual({ name: 'path', level: 'B2' });
    expect(at('#/module/A1.M00')).toEqual({ name: 'module', code: 'A1.M00' });
    expect(at('#/unit/C1.M10.U2')).toEqual({ name: 'unit', code: 'C1.M10.U2' });
  });
  it('rejects unknown routes', () => {
    expect(at('#/path/D1').name).toBe('notFound');
    expect(at('#/admin').name).toBe('notFound');
  });
});
