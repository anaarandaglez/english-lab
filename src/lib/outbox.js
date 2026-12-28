// Local copy and change queue (ARQUITECTURA FUNCIONAL, "Conservación del progreso").
// Every change is written locally first and queued; the queue is sent when the server
// answers. Nothing is removed locally until the server confirms it.
const key = (userId, name) => `english-lab:${userId}:${name}`;

const read = (k, fallback) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };

export function createOutbox(userId, send) {
  const qKey = key(userId, 'outbox');
  let flushing = null;

  return {
    pending: () => read(qKey, []).length,
    // Replace any queued change for the same table/row with the newest one.
    enqueue(change) {
      const queue = read(qKey, []).filter((c) => !(c.table === change.table && c.match === change.match));
      queue.push({ ...change, at: Date.now() });
      write(qKey, queue);
    },
    async flush() {
      if (flushing) return flushing;
      const run = async () => {
        let queue = read(qKey, []);
        while (queue.length) {
          const [first] = queue;
          const ok = await send(first).catch(() => false);
          if (!ok) break;
          queue = read(qKey, []).filter((c) => !(c.table === first.table && c.match === first.match && c.at === first.at));
          write(qKey, queue);
        }
        return queue.length;
      };
      flushing = run().finally(() => { flushing = null; });
      return flushing;
    },
    clear() { try { localStorage.removeItem(qKey); } catch { /* ignore */ } },
  };
}

export const localCopy = {
  get: (userId, name, fallback) => read(key(userId, name), fallback),
  set: (userId, name, value) => write(key(userId, name), value),
  clearUser(userId) {
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
      keys.filter((k) => k?.startsWith(`english-lab:${userId}:`)).forEach((k) => localStorage.removeItem(k));
    } catch { /* ignore */ }
  },
};
