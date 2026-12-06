const app = getApp();
const { convertCloudUrls } = require('../../utils/cloud');
const Navigation = require('../../utils/navigation');
const { getStatus, nextDateBoundary } = require('../../utils/activity');
const { endedActivityAdUnitId, canUseEndedActivityAd } = require('../../utils/ads');

function hasValidDates(activity) {
    return [activity.startDate, activity.endDate].every(date => {
        const day = String(date).slice(0, 10);
        const time = Date.parse(`${day}T00:00:00Z`);
        return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === day;
    });
}

Page({
    data: {
        activity: null,
        loading: true,
        canShare: false,
        endedActivityAdUnitId: '',
        endedActivityAdLoaded: false
    },

    onLoad(options) {
        if (Navigation.ensureSharedActivityRoot(options)) return;
        this.setData({
            statusBarHeight: app.globalData.statusBarHeight,
            navBarHeight: app.globalData.navBarHeight
        });
        if (options.id) {
            this.fetchActivity(options.id);
        } else {
            this.setData({ loading: false });
            wx.showToast({ title: '未找到活动', icon: 'none' });
        }
    },

    onShow() {
        this._visible = true;
        this.updateActivityStatus();
    },

    onHide() {
        this._visible = false;
        clearTimeout(this._statusTimer);
    },

    updateActivityStatus() {
        clearTimeout(this._statusTimer);
        if (this._disposed) return;
        const activity = this.data.activity;
        const status = activity && getStatus(activity.startDate, activity.endDate);
        const canShare = status === 'ongoing';
        if (canShare !== this.data.canShare) this.setData({ canShare });

        if (activity && this._visible) {
            if (status === 'ended' && this._contentReady && !this._endedActivityAdRequested &&
                canUseEndedActivityAd() && hasValidDates(activity)) {
                this._endedActivityAdRequested = true;
                this.setData({ endedActivityAdUnitId });
            }
            this._statusTimer = setTimeout(() => this.updateActivityStatus(), nextDateBoundary());
        }
    },

    onEndedActivityAdLoad() {
        if (!this._disposed && this.data.endedActivityAdUnitId && !this.data.endedActivityAdLoaded) {
            this.setData({ endedActivityAdLoaded: true });
        }
    },

    dismissEndedActivityAd() {
        if (!this._disposed && this.data.endedActivityAdUnitId) {
            this.setData({ endedActivityAdUnitId: '', endedActivityAdLoaded: false });
        }
    },

    _setupWorkletAnimations() {
        try {
            const { shared, timing } = wx.worklet;
            const scrollY = shared(0);
            this._scrollY = scrollY;

            this.applyAnimatedStyle('#cover-img', () => {
                'worklet';
                const y = scrollY.value;
                const parallax = Math.max(0, y) * 0.4;
                const pullScale = 1 + Math.max(0, -y) * 0.002;
                return {
                    transform: `translateY(-${parallax}px) scale(${pullScale})`
                };
            });

            const cardScale = shared(0.95);
            const cardOpacity = shared(0);
            this.applyAnimatedStyle('#detail-card', () => {
                'worklet';
                return {
                    transform: `scale(${cardScale.value})`,
                    opacity: cardOpacity.value
                };
            });
            cardScale.value = timing(1, { duration: 600 });
            cardOpacity.value = timing(1, { duration: 500 });
        } catch (err) {
            console.warn('Worklet parallax fallback:', err);
        }
    },

    onDetailScroll(e) {
        if (this._scrollY) {
            this._scrollY.value = e.detail.scrollTop;
        }
    },

    async fetchActivity(id) {
        if (app.globalData.cloudReady) {
            await app.globalData.cloudReady;
        }
        if (this._disposed) return;
        if (!app.globalData.cloud) {
            this.setData({ loading: false });
            wx.showToast({ title: '云环境初始化失败', icon: 'none' });
            return;
        }
        const db = app.globalData.cloud.database();
        try {
            const res = await db.collection('activities').doc(id).get();
            if (this._disposed) return;
            if (res.data && !res.data.isDeleted) {
                const activity = res.data;
                await convertCloudUrls([activity]);
                if (this._disposed) return;
                const start = activity.startDate ? activity.startDate.substring(5, 10).replace('-', '/') : '';
                const end = activity.endDate ? activity.endDate.substring(5, 10).replace('-', '/') : '';
                activity.dateStr = start && end ? `${start}-${end}` : start;

                this.setData({ activity, loading: false }, () => {
                    if (this._disposed) return;
                    this._contentReady = true;
                    this._setupWorkletAnimations();
                    this.updateActivityStatus();
                });
            } else {
                this.setData({ loading: false });
            }
        } catch (e) {
            if (this._disposed) return;
            console.error('获取活动详情失败', e);
            wx.showToast({ title: '活动不存在或已被删除', icon: 'none' });
            this.setData({ loading: false });
        }
    },

    onShareAppMessage() {
        const { activity } = this.data;
        if (!activity) return {};
        const starsInfo = activity.stars ? ` · ${activity.stars}星辰奖励` : '';
        return {
            title: `📌 ${activity.title || '活动详情'}${starsInfo}`,
            path: `/pages/activity/activity?activityId=${encodeURIComponent(activity._id)}`,
            imageUrl: activity.imgUrl || ''
        };
    },

    onShareTimeline() {
        const { activity } = this.data;
        if (!activity) return {};
        const starsInfo = activity.stars ? ` · ${activity.stars}星辰` : '';
        return {
            title: `${activity.title || '活动详情'}${starsInfo}`,
            query: `id=${activity._id}`,
            imageUrl: activity.imgUrl || ''
        };
    },

    onCoverError() {
        this.setData({ 'activity.imgUrl': '/images/zhanwei.png' });
    },

    onUnload() {
        this._disposed = true;
        this.onHide();
    },
    onNavBack() { Navigation.back(); }
});
