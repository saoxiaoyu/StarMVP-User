const CACHE_KEY = '__cloud_img_cache__';
const CACHE_TTL = 30 * 60 * 1000;
const BATCH_SIZE = 50;
const MAX_RETRIES = 3;
const MAX_MEM_ENTRIES = 200;

let _memCache = null;
const _inflight = new Map();
let _cacheGeneration = 0;

function _getCache() {
    if (_memCache) return _memCache;
    try {
        const raw = wx.getStorageSync(CACHE_KEY);
        if (!raw) {
            _memCache = {};
            return _memCache;
        }
        const now = Date.now();
        const cache = {};
        for (const [fileID, entry] of Object.entries(raw)) {
            if (now - entry.ts < CACHE_TTL) {
                cache[fileID] = entry;
            }
        }
        _memCache = cache;
        return _memCache;
    } catch (e) {
        _memCache = {};
        return _memCache;
    }
}

function _setCache(cache) {
    _memCache = cache;
    try {
        wx.setStorage({
            key: CACHE_KEY,
            data: cache,
            fail: (e) => console.warn('[cloud-img-cache] storage write failed', e)
        });
    } catch (e) {
        console.warn('[cloud-img-cache] storage write failed', e);
    }
}

async function _fetchWithRetry(fileList) {
    const app = getApp();
    if (app && app.globalData && app.globalData.cloudReady) await app.globalData.cloudReady;
    if (!app || !app.globalData || !app.globalData.cloud) return [];

    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        try {
            const res = await app.globalData.cloud.getTempFileURL({ fileList });
            return res.fileList || [];
        } catch (err) {
            console.warn(`[cloud-img-cache] attempt ${attempt + 1}/${MAX_RETRIES} failed:`, err);
            if (attempt < MAX_RETRIES - 1) {
                await new Promise(r => setTimeout(r, 500 * Math.pow(2, attempt)));
            }
        }
    }
    console.error('[cloud-img-cache] getTempFileURL failed after', MAX_RETRIES, 'retries');
    return [];
}

async function batchResolve(fileIDs) {
    if (!fileIDs || fileIDs.length === 0) return {};

    const cache = _getCache();
    const generation = _cacheGeneration;
    const result = {};
    const toFetch = [];
    const pending = [];

    for (const fid of new Set(fileIDs)) {
        if (!fid || !fid.startsWith('cloud://')) continue;
        if (cache[fid] && Date.now() - cache[fid].ts < CACHE_TTL) {
            result[fid] = cache[fid].url;
        } else {
            delete cache[fid];
            if (!_inflight.has(fid)) toFetch.push(fid);
            else pending.push(_inflight.get(fid).then(url => { if (url) result[fid] = url; }));
        }
    }

    let previous = Promise.resolve();
    for (let i = 0; i < toFetch.length; i += BATCH_SIZE) {
        const batch = toFetch.slice(i, i + BATCH_SIZE);
        const request = previous.then(() => _fetchWithRetry(batch)).catch(() => []);
        previous = request;
        batch.forEach(fid => {
            const job = request.then(items => {
                const item = items.find(value => value.fileID === fid);
                const url = item && item.tempFileURL;
                if (url && generation === _cacheGeneration) cache[fid] = { url, ts: Date.now() };
                return url;
            });
            _inflight.set(fid, job);
            pending.push(job.then(url => {
                if (url) result[fid] = url;
                if (_inflight.get(fid) === job) _inflight.delete(fid);
            }));
        });
    }

    await Promise.all(pending);
    if (generation !== _cacheGeneration) return result;

    const cacheKeys = Object.keys(cache);
    if (cacheKeys.length > MAX_MEM_ENTRIES) {
        const sorted = cacheKeys.sort((a, b) => cache[a].ts - cache[b].ts);
        sorted.slice(0, cacheKeys.length - MAX_MEM_ENTRIES).forEach(k => delete cache[k]);
    }

    if (toFetch.length) _setCache(cache);
    return result;
}

async function convertWithCache(items, fields = ['imgUrl']) {
    if (!items || items.length === 0) return items;

    const fileIDs = [];
    for (const item of items) {
        for (const field of fields) {
            if (item[field] && item[field].startsWith('cloud://')) {
                fileIDs.push(item[field]);
            }
        }
    }

    if (fileIDs.length === 0) return items;

    const urlMap = await batchResolve(fileIDs);

    for (const item of items) {
        for (const field of fields) {
            if (item[field] && urlMap[item[field]]) {
                item[field] = urlMap[item[field]];
            }
        }
    }

    return items;
}

function clearCache() {
    _cacheGeneration++;
    _inflight.clear();
    _memCache = null;
    try {
        wx.removeStorage({ key: CACHE_KEY });
    } catch (e) { }
}

module.exports = { batchResolve, convertWithCache, clearCache };
