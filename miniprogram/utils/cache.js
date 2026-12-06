const _memStore = new Map();
const MAX_KEYS = 30;
const _writes = new Map();
const _removed = new Set();

function persist(key, method, options = {}) {
    const previous = _writes.get(key) || Promise.resolve();
    const task = previous.then(() => new Promise(resolve => {
        try {
            wx[method]({ key, ...options, complete: resolve });
        } catch (err) { resolve(); }
    }));
    _writes.set(key, task);
    task.then(() => { if (_writes.get(key) === task) _writes.delete(key); });
}

const Cache = {
    MAX_KEYS,

    get(key) {
        if (_removed.has(key)) return null;
        const now = Date.now();

        if (_memStore.has(key)) {
            const entry = _memStore.get(key);
            if (entry.expireAt && now > entry.expireAt) {
                this.remove(key);
                return null;
            }
            return entry.data;
        }

        try {
            const raw = wx.getStorageSync(key);
            if (!raw) return null;

            if (raw.expireAt && now > raw.expireAt) {
                this.remove(key);
                return null;
            }

            _memStore.set(key, raw);
            return raw.data;
        } catch (e) {
            return null;
        }
    },

    set(key, data, ttlMinutes = 60) {
        const now = Date.now();
        const entry = {
            data,
            expireAt: ttlMinutes > 0 ? now + ttlMinutes * 60 * 1000 : 0,
            cachedAt: now
        };

        if (_memStore.size >= MAX_KEYS && !_memStore.has(key)) {
            let oldestKey = null;
            let oldestTime = Infinity;
            for (const [k, v] of _memStore.entries()) {
                if (v.cachedAt < oldestTime) {
                    oldestTime = v.cachedAt;
                    oldestKey = k;
                }
            }
            if (oldestKey) {
                this.remove(oldestKey);
            }
        }

        _memStore.set(key, entry);
        _removed.delete(key);

        persist(key, 'setStorage', { data: entry,
            fail: err => console.warn(`[Cache] async storage write failed for ${key}:`, err) });
    },

    remove(key) {
        _memStore.delete(key);
        _removed.add(key);
        persist(key, 'removeStorage');
    },

    clear() {
        const keys = new Set([..._memStore.keys(), ..._writes.keys()]);
        keys.forEach(key => this.remove(key));
        _memStore.clear();
        try {
            wx.clearStorage();
        } catch (e) { }
    }
};

module.exports = Cache;
