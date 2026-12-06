const Cache = require('../../utils/cache');
const { callFn, convertCloudUrls } = require('../../utils/cloud');
const app = getApp();
const Refresher = require('../../utils/refresher');
const Navigation = require('../../utils/navigation');
const { ACTIVITY_CACHE_KEY } = require('../../utils/activity');
const { startupAdUnitId, canUseStartupAd } = require('../../utils/ads');

const STARTUP_AD_BUDGET_MS = 800;
const STARTUP_AD_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const STARTUP_AD_STORAGE_KEY = 'activity_startup_ad_last_attempt';

Page({
    data: {
        isLoading: false,
        isRefreshing: false,
        hasMore: true,
        pageFinished: false,
        totalActivities: [],
        startupAdUnitId: '',
        startupAdLoaded: false,
        refresherThreshold: 90
    },

    onLoad(options = {}) {
        const started = Date.now();
        const startupAdCandidate = app.globalData.startupAdCandidate;
        app.globalData.startupAdCandidate = false;
        if (options.activityId) {
            app.globalData.pendingEntry = Navigation.pageUrl('subpkg/activity-detail/activity-detail', { id: options.activityId });
        }
        const refresherThreshold = Refresher.threshold();
        this.setData({
            statusBarHeight: app.globalData.statusBarHeight,
            navBarHeight: app.globalData.navBarHeight,
            refresherThreshold: refresherThreshold || 90
        });
        this.initData();
        if (startupAdCandidate && !app.globalData.pendingEntry && !Object.keys(options).length && canUseStartupAd()) {
            this.prepareStartupAd(started);
        }
    },

    onShow() { Navigation.openPendingEntry(); },

    async initData() {
        this._initializing = true;
        const cached = Cache.get(ACTIVITY_CACHE_KEY);
        if (cached && cached.length > 0) {
            this.setData({ totalActivities: cached, pageFinished: true });
        } else {
            this.setData({ isLoading: true });
        }

        if (app.globalData.launchDataReady) {
            await app.globalData.launchDataReady;
        }

        if (this._disposed) return;
        const fresh = Cache.get(ACTIVITY_CACHE_KEY);
        if (Array.isArray(fresh)) {
            await convertCloudUrls(fresh);
            if (this._disposed) return;
            this._nextOffset = fresh.length;
            this.setData({ totalActivities: fresh, isLoading: false, pageFinished: true, hasMore: fresh.length === 10 });
        } else await this.fetchFromServer(true, false);
        if (this._startupAdDeadline) this.dismissStartupAd();
        this._initializing = false;
    },

    async prepareStartupAd(started) {
        if (this.data.pageFinished) return;
        this._startupAdDeadline = started + STARTUP_AD_BUDGET_MS;
        this._startupAdTimer = setTimeout(() => this.dismissStartupAd(), this._startupAdDeadline - Date.now());

        try {
            const { keys } = await new Promise((success, fail) => wx.getStorageInfo({ success, fail }));
            if (!this.canLoadStartupAd()) return;
            if (keys.includes(STARTUP_AD_STORAGE_KEY)) {
                const { data: lastAttempt } = await new Promise((success, fail) =>
                    wx.getStorage({ key: STARTUP_AD_STORAGE_KEY, success, fail }));
                if (Number.isFinite(lastAttempt) && Date.now() - lastAttempt < STARTUP_AD_COOLDOWN_MS) {
                    this.dismissStartupAd();
                    return;
                }
            }
            if (!this.canLoadStartupAd()) return;
            await new Promise((success, fail) =>
                wx.setStorage({ key: STARTUP_AD_STORAGE_KEY, data: Date.now(), success, fail }));
            if (this.canLoadStartupAd()) this.setData({ startupAdUnitId });
        } catch (error) {
            this.dismissStartupAd();
        }
    },

    canLoadStartupAd() {
        return !this._disposed && !this.data.pageFinished && Date.now() < this._startupAdDeadline;
    },

    startupAdLoad() {
        if (!this.data.startupAdUnitId || this.data.startupAdLoaded) return;
        if (!this.canLoadStartupAd()) {
            this.dismissStartupAd();
            return;
        }
        this.clearStartupAdDeadline();
        this.setData({ startupAdLoaded: true });
    },

    startupAdError(e) {
        if (!this.data.startupAdUnitId) return;
        console.warn('首页全屏广告不可用', e && e.detail && e.detail.errCode);
        this.dismissStartupAd();
    },

    startupAdClose() { this.dismissStartupAd(); },

    clearStartupAdDeadline() {
        clearTimeout(this._startupAdTimer);
        this._startupAdDeadline = 0;
    },

    dismissStartupAd() {
        this.clearStartupAdDeadline();
        if (!this._disposed && this.data.startupAdUnitId) {
            this.setData({ startupAdUnitId: '', startupAdLoaded: false });
        }
    },

    onPulling(e) { Refresher.pull(this, '_pullShareY', '#refresher-icon', e); },

    onRestore() { Refresher.settle(this, '_pullShareY'); },

    async onPullDownRefresh() {
        if (this._isPulling || this._initializing) return;
        this._isPulling = true;
        this.setData({ isRefreshing: true, hasMore: true });

        if (this._pullShareY) {
            this._pullShareY.value = wx.worklet.timing(75, { duration: 200 });
        }

        try {
            await this.fetchFromServer(true, false);
        } finally {
            if (this._disposed) return;
            this.setData({ isRefreshing: false });
            this._isPulling = false;
            if (this._pullShareY) {
                this._pullShareY.value = wx.worklet.timing(0, { duration: 250 });
            }
        }
    },

    onReachBottom() {
        if (this._initializing || this.data.isRefreshing || !this.data.hasMore || this.data.isLoading) return;
        this.fetchFromServer(false, false);
    },

    async fetchFromServer(isFirstPage = true, isSilent = false) {
        if (this._fetching && !isFirstPage) return;
        const requestId = this._requestId = (this._requestId || 0) + 1;
        this._fetching = true;
        if (!this.data.totalActivities.length) Refresher.dispose(this, '_pullShareY', '#refresher-icon');
        if (!isSilent) this.setData({ isLoading: true });
        const offset = isFirstPage ? 0 : (this._nextOffset || 0);

        try {
            const res = await callFn('getActivities', { offset, limit: 10, sortBy: 'activityTime' });
            if (res.result.code !== 0) throw new Error(res.result.msg || '加载失败');
            const list = res.result.data || [];
            await convertCloudUrls(list);
            if (this._disposed || requestId !== this._requestId) return;
            this._nextOffset = offset + list.length;
            const hasMore = typeof res.result.hasMore === 'boolean' ? res.result.hasMore : list.length === 10;
            if (isFirstPage) {
                Cache.set(ACTIVITY_CACHE_KEY, list, 10);
                this.setData({ totalActivities: list, hasMore, pageFinished: true });
            } else {

                const seen = new Set(this.data.totalActivities.map(item => item._id));
                let next = this.data.totalActivities.length;
                const updates = { hasMore, pageFinished: true };
                list.forEach(item => {
                    if (seen.has(item._id)) return;
                    seen.add(item._id);
                    updates[`totalActivities[${next++}]`] = item;
                });
                this.setData(updates);
            }
        } catch (err) {
            if (this._disposed || requestId !== this._requestId) return;
            console.error(err);
            if (!isSilent) wx.showToast({ title: '加载失败，请下拉重试', icon: 'none' });
        } finally {
            if (!this._disposed && requestId === this._requestId) {
                this._fetching = false;
                this.setData({ isLoading: false });
            }
        }
    },

    onHide() {
        this.dismissStartupAd();
        Refresher.dispose(this, '_pullShareY', '#refresher-icon');
    },

    onUnload() { this._disposed = true; this.onHide(); }
});
