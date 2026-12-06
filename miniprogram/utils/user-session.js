const Cache = require('./cache');
const USER_CACHE_KEY = 'cachedUser';
const LADDER_MEMBER_CACHE_KEY = 'ladder_member_page1';
const DERIVED_KEYS = ['userInfo', 'pointsHistory', 'cachedBadges', LADDER_MEMBER_CACHE_KEY, 'ladder_global_page1', 'ladder_page1'];

function version() {
    return getApp().globalData.sessionVersion || 0;
}

function isCurrent(expected) {
    return expected === version();
}

function read() {
    const data = getApp().globalData;
    return data.sessionLoggedOut ? null : (data.userInfo || Cache.get(USER_CACHE_KEY));
}

function commit(user, expected = version()) {
    const data = getApp().globalData;
    if (!isCurrent(expected) || data.sessionLoggedOut) return false;
    data.userInfo = user || null;
    Cache.remove('userInfo');
    if (user) Cache.set(USER_CACHE_KEY, user, 9999);
    else Cache.remove(USER_CACHE_KEY);
    return true;
}

function login(user) {
    const data = getApp().globalData;
    data.sessionVersion = version() + 1;
    data.sessionLoggedOut = false;
    DERIVED_KEYS.forEach(key => Cache.remove(key));
    commit(user);
    data.userFetchedAt = Date.now();
}

function logout() {
    const data = getApp().globalData;
    data.sessionVersion = version() + 1;
    data.sessionLoggedOut = true;
    data.userInfo = null;
    data.userFetchedAt = 0;
    data.loginReady = null;
    [USER_CACHE_KEY, ...DERIVED_KEYS].forEach(key => Cache.remove(key));
}

module.exports = { version, isCurrent, read, commit, login, logout, LADDER_MEMBER_CACHE_KEY };
