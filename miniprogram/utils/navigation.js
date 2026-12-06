const ACTIVITY = 'pages/activity/activity';
let navigating = false;
function pageUrl(route, options = {}) {
    const query = Object.keys(options).map(key => `${encodeURIComponent(key)}=${encodeURIComponent(options[key])}`).join('&');
    return `/${route}${query ? '?' + query : ''}`;
}

function ensureSharedActivityRoot(options) {
    if (getCurrentPages().length > 1) return false;
    const app = getApp();
    app.globalData.pendingEntry = pageUrl('subpkg/activity-detail/activity-detail', options);
    if (app.globalData.rebuildingEntry) return true;
    app.globalData.rebuildingEntry = true;
    wx.reLaunch({ url: '/' + ACTIVITY,
        complete: () => { app.globalData.rebuildingEntry = false; },
        fail: () => { app.globalData.pendingEntry = null; wx.showToast({ title: '活动打开失败，请重试', icon: 'none' }); }
    });
    return true;
}
function openPendingEntry() {
    const app = getApp();
    const url = app.globalData.pendingEntry;
    if (!url) return;
    app.globalData.pendingEntry = null;
    wx.nextTick(() => wx.navigateTo({ url, fail: () => wx.showToast({ title: '页面打开失败，请重新进入', icon: 'none' }) }));
}
function back() {
    if (getCurrentPages().length > 1) wx.navigateBack({ delta: 1 });
    else wx.exitMiniProgram();
}
function switchSection(route) {
    if (navigating) return;
    if (![ACTIVITY, 'pages/ladder/ladder', 'pages/profile/profile', 'subpkg/login/login'].includes(route)) return;
    navigating = true;
    const options = { url: '/' + route, complete: () => { navigating = false; },
        fail: () => wx.showToast({ title: '页面打开失败，请重试', icon: 'none' }) };
    if (route === 'subpkg/login/login') wx.navigateTo(options);
    else wx.switchTab(options);
}
module.exports = { ACTIVITY, ensureSharedActivityRoot, openPendingEntry, back, pageUrl, switchSection };
