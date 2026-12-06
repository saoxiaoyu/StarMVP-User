const Session = require('./user-session');
const { callFn, invalidateReads } = require('./cloud');
const { calcLevel, getLevelProgress, getNextLevelStars } = require('./level');
const { PROPS_REGISTRY } = require('./props-registry');
const { resolveBadgeImgs } = require('./cloud-img');
const { batchResolve } = require('./cloud-img-cache');
const { beijingDate } = require('./beijing-date');
const Refresher = require('./refresher');

function resultData(response) {
    if (!response || !response.result || response.result.code !== 0) throw new Error('LOAD_FAILED');
    return response.result.data;
}

function buildBadges(user, metadata = {}, previous = []) {
    const owned = new Map((user.badges || []).map(item => {
        const date = item.earnedAt && new Date(item.earnedAt);
        return [item.badgeId || item.propId, { ...item,
            earnedAt: date && !isNaN(date.getTime())
                ? beijingDate(date).day.replace(/-/g, '/') : item.earnedAt }];
    }));
    const badges = Object.values(PROPS_REGISTRY).filter(prop => prop.type === 'badge')
        .filter(prop => owned.has(prop.id) || !prop.isHidden).map(prop => {
            const record = owned.get(prop.id);
            if (record) return { ...prop, ...record, badgeId: prop.id, isOwned: true };
            const badge = { ...prop, badgeId: prop.id, isOwned: false };
            if (prop.progressField && prop.targetValue) {
                const current = prop.progressField === 'stars' ? user.stars || 0 : (user.stats || {})[prop.progressField] || 0;
                badge.progressCurrent = Math.min(current, prop.targetValue);
                badge.progressTarget = prop.targetValue;
                badge.progressPercent = Math.min(Math.floor(current / prop.targetValue * 100), 100);
            }
            return badge;
        });
    owned.forEach((record, id) => {
        if (PROPS_REGISTRY[id]) return;
        const meta = metadata[id] || previous.find(item => item.badgeId === id);
        badges.push(meta ? { ...meta, ...record, badgeId: id, isOwned: true, archived: !!meta.isArchived }
            : { ...record, badgeId: id, name: '徽章资料暂不可用', imgUrl: '/images/zhanwei.png', isOwned: true });
    });
    return badges;
}

const profileDataMethods = {
    _isProfileCurrent(request, session) {
        return !this._disposed && request === this._profileRequest && Session.isCurrent(session);
    },

    _resetAccountView() {
        this._calendarRequest = (this._calendarRequest || 0) + 1;
        this._unsortedBadges = [];
        this._shareImagePath = '';
        this._shareImageDirty = true;
        if (this._cancelShareImage) this._cancelShareImage();
        if (this._clearTransientAnimations) this._clearTransientAnimations();
        this._cancelQrGeneration();
        this.setData({ pointsHistory: [], badgesList: [], calendarDays: [], calendarStreak: 0,
            historyLoading: false, badgesLoading: false, calendarLoading: false,
            historyError: false, badgesError: false, calendarError: false, profileError: false,
            isCheckingIn: false, showQrModal: false, qrReady: false, qrSaving: false,
            showCheckinPanel: false, checkinScannedList: [], checkinActivityOptions: [],
            checkinActivityId: '', checkinActivityTitle: '', checkinSubmitting: false });
    },

    _renderUser(user) {
        if (this._cancelShareImage) this._cancelShareImage();
        const previous = this.data.userInfo;
        const sameAvatar = previous && user && previous.avatarUrl === user.avatarUrl;
        const avatar = sameAvatar && this.data.avatarUrl || user && user.avatarUrl;
        this.setData({ userInfo: user || { nickname: '星际旅客', email: '', stars: 0, currentStars: 0 },
            avatarUrl: avatar && !avatar.startsWith('cloud://') ? avatar : '/images/zhanwei.png',
            levelInfo: user ? calcLevel(user.stars || 0) : null,
            levelProgress: user ? getLevelProgress(user.stars || 0) : 0,
            nextLevelStars: user ? getNextLevelStars(user.stars || 0) : 0,
            isActiveAdmin: !!(user && user.activeAdmin), dataReady: true }, () => {
            if (!this._firstContentAt) {
                this._firstContentAt = Date.now();
                getApp().globalData.profileMetrics = { firstContentMs: Date.now() - this._profileStartedAt };
            }
        });
        this._shareImageDirty = true;
    },

    initData({ initial = false, force = false } = {}) {
        const app = getApp();
        const session = Session.version();
        if (this._refreshPromise && this._profileSession === session && !force) return this._refreshPromise;
        if (this._profileSession !== session) this._resetAccountView();
        this._profileSession = session;
        const request = this._profileRequest = (this._profileRequest || 0) + 1;
        const current = () => this._isProfileCurrent(request, session);
        if (force) invalidateReads(['getLaunchData', 'getPointsHistory', 'getCheckinCalendar', 'getBadgesByIds']);
        const cached = Session.read();
        if (cached || app.globalData.sessionLoggedOut) this._renderUser(cached);
        if (cached) this.setData({ historyLoading: true, badgesLoading: true, calendarLoading: true });
        const run = async () => {
            if (app.globalData.sessionLoggedOut) return;
            let user = cached;
            try {
                if (initial && app.globalData.launchDataReady) await app.globalData.launchDataReady;
                if (!current()) return;
                if (force || !app.globalData.userFetchedAt || Date.now() - app.globalData.userFetchedAt >= 30000) {
                    const data = resultData(await callFn('getLaunchData'));
                    if (!current()) return;
                    user = data.userInfo || null;
                    Session.commit(user, session);
                    app.globalData.userFetchedAt = Date.now();
                } else user = Session.read();
                if (!current()) return;
                this._lastRefreshAt = app.globalData.userFetchedAt;
                this.setData({ profileError: false });
            } catch (error) {
                if (!current()) return;
                this.setData({ profileError: true });
            }
            if (!current()) return;
            if (!user) {
                const failed = this.data.profileError;
                this._resetAccountView();
                this._renderUser(null);
                this.setData({ profileError: failed });
                return;
            }
            this._renderUser(user);
            await Promise.all([this._loadAvatar(user, request, session), this._loadHistory(request, session),
                this._loadBadges(user, request, session), this.fetchCalendar()]);
            if (current()) {
                const metrics = app.globalData.profileMetrics || (app.globalData.profileMetrics = {});
                metrics.sectionsReadyMs = Date.now() - this._profileStartedAt;
            }
        };
        const task = run().finally(() => {
            if (this._refreshPromise === task) this._refreshPromise = null;
            if (current()) this.setData({ isRefreshing: false });
        });
        this._refreshPromise = task;
        return task;
    },

    async onProfileRefresh() {
        if (this.data.isRefreshing || this.data.isCheckingIn) return;
        this.setData({ isRefreshing: true });
        Refresher.settle(this, '_pullProfile', 75, 200);
        try { await this.initData({ force: true }); }
        finally {
            if (!this._disposed) {
                this.setData({ isRefreshing: false });
                Refresher.settle(this, '_pullProfile', 0, 250);
            }
        }
    },

    async _loadAvatar(user, request, session) {
        if (!user.avatarUrl || !user.avatarUrl.startsWith('cloud://')) return;
        try {
            const urls = await batchResolve([user.avatarUrl]);
            if (this._isProfileCurrent(request, session)) this.setData({ avatarUrl: urls[user.avatarUrl] || '/images/zhanwei.png' });
        } catch (error) {                                                          }
    },

    async _loadHistory(request = this._profileRequest, session = Session.version()) {
        this.setData({ historyLoading: true, historyError: false });
        try {
            const history = resultData(await callFn('getPointsHistory'));
            if (!this._isProfileCurrent(request, session)) return;
            const pointsHistory = history.map(item => {
                const date = new Date(item.createdAt);
                return { ...item, timeStr: `${date.getMonth() + 1}-${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}` };
            });
            this.setData({ pointsHistory });
        } catch (error) {
            if (this._isProfileCurrent(request, session)) this.setData({ historyError: true });
        } finally {
            if (this._isProfileCurrent(request, session)) this.setData({ historyLoading: false });
        }
    },

    async _loadBadges(user, request = this._profileRequest, session = Session.version()) {
        this.setData({ badgesLoading: true, badgesError: false });
        try {
            const ids = [...new Set((user.badges || []).map(item => item.badgeId || item.propId).filter(id => id && !PROPS_REGISTRY[id]))];
            const metadata = {};
            if (ids.length) {
                const rows = resultData(await callFn('getBadgesByIds', { badgeIds: ids }));
                rows.forEach(item => { metadata[item.badgeId] = item; });
            }
            if (!this._isProfileCurrent(request, session)) return;
            const badges = buildBadges(user, metadata, this.data.badgesList);

            this._unsortedBadges = badges;
            this.setData({ badgesList: this._sortBadges(badges, this.data.badgeSortMode, this.data.badgeSortAsc) });
            const resolved = await resolveBadgeImgs(badges.map(item => ({ ...item })));
            if (!this._isProfileCurrent(request, session)) return;
            const failed = resolved.some(item => (item.imgUrl || '').startsWith('cloud://'));
            resolved.forEach(item => { if ((item.imgUrl || '').startsWith('cloud://')) item.imgUrl = '/images/zhanwei.png'; });
            this._unsortedBadges = resolved;
            if (this._cancelShareImage) this._cancelShareImage();
            this.setData({ badgesList: this._sortBadges(resolved, this.data.badgeSortMode, this.data.badgeSortAsc), badgesError: failed });
            this._shareImageDirty = true;
        } catch (error) {
            if (this._isProfileCurrent(request, session)) this.setData({ badgesError: true });
        } finally {
            if (this._isProfileCurrent(request, session)) this.setData({ badgesLoading: false });
        }
    },

    retryHistory() { if (!this.data.historyLoading && Session.read()) return this._loadHistory(); },
    retryBadges() { if (!this.data.badgesLoading && Session.read()) return this._loadBadges(Session.read()); },
    retryCalendar() { if (!this.data.calendarLoading && Session.read()) return this.fetchCalendar(); },

    async fetchCalendar(year = this.data.calendarYear, month = this.data.calendarMonth) {
        if (!Session.read()) return;
        const session = Session.version();
        const request = this._calendarRequest = (this._calendarRequest || 0) + 1;
        const current = () => !this._disposed && Session.isCurrent(session) && request === this._calendarRequest
            && year === this.data.calendarYear && month === this.data.calendarMonth;
        const changed = year !== this.data.calendarYear || month !== this.data.calendarMonth;
        this.setData({ calendarYear: year, calendarMonth: month, calendarLoading: true, calendarError: false,
            ...(changed ? { calendarDays: [] } : {}) });
        try {
            const data = resultData(await callFn('getCheckinCalendar', { year, month }));
            if (current() && data.year === year && data.month === month) {
                this.setData({ calendarDays: data.checkinDays || [], calendarStreak: data.streak || 0 });
            } else if (current()) throw new Error('CALENDAR_MONTH_MISMATCH');
        } catch (error) {
            if (current()) this.setData({ calendarError: true });
        } finally {
            if (current()) this.setData({ calendarLoading: false });
        }
    },

    onCalendarMonthChange(e) { return this.fetchCalendar(e.detail.year, e.detail.month); }
};

module.exports = { profileDataMethods, buildBadges };
