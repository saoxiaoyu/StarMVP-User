const { convertWithCache } = require('./cloud-img-cache');
const Session = require('./user-session');

const _inflightMap = new Map();
const _readEpoch = new Map();
const PROFILE_READS = new Set(['getLaunchData', 'getPointsHistory', 'getCheckinCalendar', 'getBadgesByIds']);

function invalidateReads(names) {
    names.filter(name => PROFILE_READS.has(name)).forEach(name => _readEpoch.set(name, (_readEpoch.get(name) || 0) + 1));
}

const callFn = (name, data = {}) => {
    const session = Session.version();
    const key = session + ':' + name + ':' + (_readEpoch.get(name) || 0) + ':' + JSON.stringify(data);
    if (_inflightMap.has(key)) return _inflightMap.get(key);

    const app = getApp();
    const promise = Promise.resolve(app.globalData.cloudReady).then(() => {
        if (!Session.isCurrent(session)) throw new Error('SESSION_CHANGED');
        if (!app.globalData.cloud) throw new Error('Cloud not initialized yet');
        const counts = app.globalData.cloudRequestCounts || (app.globalData.cloudRequestCounts = {});
        counts[name] = (counts[name] || 0) + 1;
        return app.globalData.cloud.callFunction({ name, data });
    }).then(result => {
        if (!Session.isCurrent(session)) throw new Error('SESSION_CHANGED');
        return result;
    })
        .finally(() => _inflightMap.delete(key));
    _inflightMap.set(key, promise);
    return promise;
};

const convertCloudUrls = async (list, field = 'imgUrl') => {
    if (!list || list.length === 0) return list;
    return convertWithCache(list, [field]);
};

module.exports = { callFn, convertCloudUrls, invalidateReads };
