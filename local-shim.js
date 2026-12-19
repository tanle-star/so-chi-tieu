// Sổ chi tiêu – bản độc lập: lưu mọi thứ trong máy (IndexedDB), không cần Claude.
window.__STANDALONE = true;
(function () {
  const DBN = 'so-chi-tieu-local';
  let dbp;
  function idb() {
    return dbp || (dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DBN, 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('docs')) d.createObjectStore('docs');
        if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs');
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
  }
  async function run(store, mode, fn) {
    const d = await idb();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode);
      const req = fn(t.objectStore(store));
      t.oncomplete = () => res(req && req.result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  }
  let cache = null, loading = null;
  function all() {
    if (cache) return Promise.resolve(cache);
    return loading || (loading = idb().then(d => new Promise((res, rej) => {
      const out = new Map();
      const c = d.transaction('docs', 'readonly').objectStore('docs').openCursor();
      c.onsuccess = () => { const cur = c.result; if (cur) { out.set(cur.key, cur.value); cur.continue(); } else { cache = out; res(out); } };
      c.onerror = () => rej(c.error);
    })));
  }
  const meta = { fromCache: false, hasPendingWrites: false };
  const snap = () => {
    const docs = [...cache.entries()].map(([id, v]) => ({ id, exists: true, data: () => v, metadata: meta }));
    return { docs, size: docs.length, empty: !docs.length, metadata: meta, docChanges: () => [] };
  };
  const subs = new Set();
  const notify = () => { const s = snap(); subs.forEach(f => { try { f(s); } catch (e) { console.error(e); } }); };
  const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  function ref(id) {
    return {
      id, path: id,
      async get() { await all(); const v = cache.get(id); return { id, exists: v !== undefined, data: () => v, metadata: meta }; },
      async set(v) { const c = JSON.parse(JSON.stringify(v)); await run('docs', 'readwrite', s => s.put(c, id)); (await all()).set(id, c); notify(); },
      async update(v) { await all(); const cur = cache.get(id); if (!cur) throw { code: 'invalid_argument', message: 'missing' }; return this.set({ ...cur, ...v }); },
      async delete() { await run('docs', 'readwrite', s => s.delete(id)); (await all()).delete(id); notify(); }
    };
  }
  const col = {
    doc: id => ref(id || rid()),
    onSnapshot(cb, err) {
      subs.add(cb);
      all().then(() => cb(snap())).catch(e => err && err({ code: 'unavailable', message: String(e) }));
      return () => subs.delete(cb);
    },
    async add(v) { const r = ref(rid()); await r.set(v); return r; }
  };
  const db = { collection: () => col, doc: p => ref(String(p).split('/').pop()) };
  const assets = {
    async upload(b) { const id = 'b' + rid(); await run('blobs', 'readwrite', s => s.put(b, id)); return { id, url: './_blob/' + id, sizeBytes: b.size, contentType: b.type }; },
    async delete(id) { await run('blobs', 'readwrite', s => s.delete(id)); },
    async list() { return { assets: [], usage: {} }; }
  };
  const user = { id: async () => 'me', isOwner: async () => true, canEdit: async () => true, can: async () => true };
  window.claude = { use: async n => n === 'db' ? db : n === 'user' ? user : n === 'assets' ? assets : null };
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {}));
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
})();
