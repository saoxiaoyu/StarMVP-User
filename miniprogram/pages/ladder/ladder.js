const Cache = require('../../utils/cache');
const { calcLevel } = require('../../utils/level');
const { callFn } = require('../../utils/cloud');
const { batchResolve } = require('../../utils/cloud-img-cache');
const Session = require('../../utils/user-session');
const { switchSection } = require('../../utils/navigation');
const app = getApp();
const Refresher = require('../../utils/refresher');

const PAGE_SIZE = 20;
const CACHE_MINUTES = 5;
const PREVIEW_CACHE_KEY = 'ladder_guest_preview';
const GUEST_TAIL_DELAY_MS = 500;
const EMPTY_RANKINGS = {
    globalList: [],
    gradeList: [],
    myGrade: '',
    isLoadingGlobal: false,
    isLoadingGrade: false,
    isGuestTailLoading: false,
    isRefreshingGlobal: false,
    isRefreshingGrade: false,
    globalOffset: 0,
    gradeOffset: 0,
    globalHasMore: false,
    gradeHasMore: false,
    hasLoadedGrade: false,
    pageFinishedGlobal: false,
    pageFinishedGrade: false
};

Page({
    data: {
        ...EMPTY_RANKINGS,
        activeTab: 'global',
        isLoadingGlobal: true,
        isGuest: false,
        myOpenid: '',
        refresherThreshold: 90
    },

    onLoad() {
        Cache.remove('ladder_global_page1');
        Cache.remove('ladder_page1');
        const refresherThreshold = Refresher.threshold();
        this.setData({
            statusBarHeight: app.globalData.statusBarHeight,
            navBarHeight: app.globalData.navBarHeight,
            refresherThreshold: refresherThreshold || 90
        });
    },

    onShow() { return this.initData(); },

    onHide() {
        clearTimeout(this._guestTailTimer);
        this._guestTailTimer = null;
        this._guestTailShown = false;
        if (!this._disposed && this.data.isGuestTailLoading) this.setData({ isGuestTailLoading: false });
        Refresher.dispose(this, '_pullGlobal', '#refresher-icon-global');
        Refresher.dispose(this, '_pullGrade', '#refresher-icon-grade');
    },

    onUnload() { this._disposed = true; this.onHide(); },

    async initData() {
        if (!this._rankSession && app.globalData.launchDataReady) {
            await app.globalData.launchDataReady;
        }
        if (this._disposed) return;

        const version = Session.version();
        const userInfo = app.globalData.userInfo;
        const openid = (userInfo && userInfo._openid) || '';
        const openGrade = this._openGradeAfterLogin;
        this._openGradeAfterLogin = false;
        if (!this._rankSession || this._rankSession.version !== version || this._rankSession.openid !== openid) {
            this._rankSession = { version, openid };
            if (!openid) Cache.remove(Session.LADDER_MEMBER_CACHE_KEY);
            const activeTab = openid && openGrade ? 'grade' : this.data.activeTab;
            this.setData({ ...EMPTY_RANKINGS, activeTab: openid ? activeTab : 'global', isGuest: !openid, myOpenid: openid });
        }
        return this.loadActiveTab();
    },

    isCurrentRankSession(session = this._rankSession) {
        const userInfo = app.globalData.userInfo;
        const openid = (userInfo && userInfo._openid) || '';
        return Boolean(session) && !this._disposed && session === this._rankSession
            && Session.isCurrent(session.version) && session.openid === openid;
    },

    loadActiveTab() {
        if (!this.isCurrentRankSession()) return;
        if (this.data.activeTab === 'grade') {
            if (!this.data.isGuest && !this.data.hasLoadedGrade) return this.fetchGrade();
            return;
        }
        if (this.data.isGuest || !this.data.pageFinishedGlobal) return this.fetchGlobal(true, true);
    },

    switchTab(e) {
        const tab = e.currentTarget.dataset.tab;
        if (tab === 'grade' && this.data.isGuest) {
            this._openGradeAfterLogin = true;
            switchSection('subpkg/login/login');
            return;
        }
        if (tab === this.data.activeTab) return;
        this.onHide();
        this.setData({ activeTab: tab });
        return this.loadActiveTab();
    },

    async fetchPreview(session) {
        let list = Cache.get(PREVIEW_CACHE_KEY);
        if (!Array.isArray(list)) {
            if (!this.data.globalList.length) Refresher.dispose(this, '_pullGlobal', '#refresher-icon-global');
            this.setData({ isLoadingGlobal: true });
            try {
                const { result } = await callFn('getLadder', { type: 'preview' });
                if (!this.isCurrentRankSession(session)) return;
                if (result.code !== 0 || !Array.isArray(result.data)) throw new Error('游客排行暂不可用');

                list = result.data.slice(0, PAGE_SIZE).map(row => ({ stars: Number(row && row.stars) || 0 }));
                Cache.set(PREVIEW_CACHE_KEY, list, CACHE_MINUTES);
            } catch (error) {
                if (this.isCurrentRankSession(session)) wx.showToast({ title: '加载失败', icon: 'none' });
                return;
            } finally {
                if (this.isCurrentRankSession(session)) this.setData({ isLoadingGlobal: false });
            }
        }

        const preview = list.slice(0, PAGE_SIZE).map((row, index) => ({
            _id: 'preview-' + (index + 1),
            nickname: '匿名成员',
            avatarUrl: '/images/zhanwei.png',
            stars: Number(row && row.stars) || 0
        }));
        return this.processList(preview, 'global', session);
    },

    async fetchGlobal(isFirstPage = true, useCache = false) {
        const session = this._rankSession;
        if (!this.isCurrentRankSession(session) || this.data.isLoadingGlobal) return;
        if (this.data.isGuest) {
            if (isFirstPage) return this.fetchPreview(session);
            return;
        }

        if (!this.data.globalList.length) Refresher.dispose(this, '_pullGlobal', '#refresher-icon-global');
        this.setData({ isLoadingGlobal: true });

        const offset = isFirstPage ? 0 : this.data.globalOffset;

        try {
            const cached = useCache && Cache.get(Session.LADDER_MEMBER_CACHE_KEY);
            const cachedList = cached && cached.openid === session.openid ? cached.list : null;
            const result = cachedList ? { code: 0, data: cachedList }
                : (await callFn('getLadder', { type: 'global', offset, limit: PAGE_SIZE })).result;
            if (!this.isCurrentRankSession(session)) return;
            if (result.code === 0) {
                const list = result.data || [];

                if (isFirstPage && !cachedList) {
                    if (list.length > 0) {
                        Cache.set(Session.LADDER_MEMBER_CACHE_KEY, { openid: session.openid, list }, CACHE_MINUTES);
                    } else {
                        Cache.remove(Session.LADDER_MEMBER_CACHE_KEY);
                    }
                }

                const newTotal = isFirstPage ? list : this.data.globalList.concat(list);
                await this.processList(newTotal, 'global', session);
                if (!this.isCurrentRankSession(session)) return;

                this.setData({
                    globalOffset: offset + list.length,
                    globalHasMore: list.length === PAGE_SIZE,
                    pageFinishedGlobal: true
                });
            }
        } catch (err) {
            if (this.isCurrentRankSession(session)) {
                console.error(err);
                wx.showToast({ title: '加载失败', icon: 'none' });
            }
        } finally {
            if (this.isCurrentRankSession(session)) this.setData({ isLoadingGlobal: false });
        }
    },

    async fetchGrade(isFirstPage = true) {
        const session = this._rankSession;
        if (!this.isCurrentRankSession(session) || this.data.isGuest || this.data.isLoadingGrade) return;

        if (!this.data.gradeList.length) Refresher.dispose(this, '_pullGrade', '#refresher-icon-grade');
        this.setData({ isLoadingGrade: true });

        const offset = isFirstPage ? 0 : this.data.gradeOffset;

        try {
            const res = await callFn('getLadder', { type: 'grade', offset, limit: PAGE_SIZE });
            if (!this.isCurrentRankSession(session)) return;
            if (res.result.code === 0) {
                const list = res.result.data || [];
                const newTotal = isFirstPage ? list : this.data.gradeList.concat(list);
                await this.processList(newTotal, 'grade', session);
                if (!this.isCurrentRankSession(session)) return;

                this.setData({
                    gradeOffset: offset + list.length,
                    gradeHasMore: list.length === PAGE_SIZE,
                    myGrade: res.result.myGrade || '',
                    hasLoadedGrade: true,
                    pageFinishedGrade: true
                });
            } else if (res.result.code === -2) {
                this.setData({ myGrade: '', hasLoadedGrade: true, pageFinishedGrade: true });
                wx.showToast({ title: '未找到年级信息', icon: 'none' });
            }
        } catch (err) {
            if (this.isCurrentRankSession(session)) {
                console.error(err);
                wx.showToast({ title: '加载失败', icon: 'none' });
            }
        } finally {
            if (this.isCurrentRankSession(session)) this.setData({ isLoadingGrade: false });
        }
    },

    onReachBottom() {
        if (this.data.isGuest) {
            const session = this._rankSession;
            if (!this.isCurrentRankSession(session) || this._guestTailShown ||
                this.data.isLoadingGlobal || !this.data.globalList.length) return;

            this._guestTailShown = true;
            this.setData({ isGuestTailLoading: true });
            this._guestTailTimer = setTimeout(() => {
                this._guestTailTimer = null;
                if (!this.isCurrentRankSession(session)) return;
                this.setData({ isGuestTailLoading: false });
                wx.showToast({ title: '加载失败，登录后查看完整排行', icon: 'none' });
            }, GUEST_TAIL_DELAY_MS);
            return;
        }
        if (this.data.globalHasMore && !this.data.isLoadingGlobal) {
            return this.fetchGlobal(false);
        }
    },

    onReachBottomGrade() {
        if (this.data.gradeHasMore && !this.data.isLoadingGrade) {
            return this.fetchGrade(false);
        }
    },

    async onPullDownRefresh() {
        const session = this._rankSession;
        if (!this.isCurrentRankSession(session) || this.data.isRefreshingGlobal || this.data.isLoadingGlobal) return;
        this.setData({ isRefreshingGlobal: true });
        Refresher.settle(this, '_pullGlobal', 75, 200);

        try {
            await this.fetchGlobal();
        } finally {
            if (this.isCurrentRankSession(session)) {
                this.setData({ isRefreshingGlobal: false });
                Refresher.settle(this, '_pullGlobal', 0, 250);
            }
        }
    },

    async onPullDownRefreshGrade() {
        const session = this._rankSession;
        if (!this.isCurrentRankSession(session) || this.data.isGuest || this.data.isRefreshingGrade || this.data.isLoadingGrade) return;
        this.setData({ isRefreshingGrade: true });
        Refresher.settle(this, '_pullGrade', 75, 200);

        try {
            await this.fetchGrade();
        } finally {
            if (this.isCurrentRankSession(session)) {
                this.setData({ isRefreshingGrade: false });
                Refresher.settle(this, '_pullGrade', 0, 250);
            }
        }
    },

    onPullingGlobal(e) { Refresher.pull(this, '_pullGlobal', '#refresher-icon-global', e); },

    onRestoreGlobal() { Refresher.settle(this, '_pullGlobal'); },

    onPullingGrade(e) { Refresher.pull(this, '_pullGrade', '#refresher-icon-grade', e); },

    onRestoreGrade() { Refresher.settle(this, '_pullGrade'); },

    onShareAppMessage() {
        const myItem = this.data.globalList.find(item => item._openid === this.data.myOpenid);

        let title = '🏆 职涯星管家天梯排行榜，来看看谁是星辰之王！';
        if (myItem) {
            title = `🚀 我在天梯排行榜第${myItem.rank}名 · ${myItem.stars}颗星辰，来挑战我吧！`;
        }

        return {
            title,
            path: '/pages/ladder/ladder',
            imageUrl: ''
        };
    },

    onShareTimeline() {
        const myItem = this.data.globalList.find(item => item._openid === this.data.myOpenid);

        let title = '职涯星管家 · 星际天梯排行榜';
        if (myItem) {
            title = `天梯第${myItem.rank}名 · ${myItem.stars}颗星辰 · ${myItem.levelText}`;
        }

        return {
            title,
            query: '',
            imageUrl: ''
        };
    },

    onImgError() {

    },

    async processList(list, type, session) {
        if (!this.isCurrentRankSession(session)) return;
        const formatted = list.map((item, index) => {
            const levelObj = calcLevel(item.stars || 0);
            return {
                ...item,
                rank: index + 1,
                levelText: levelObj.label,
                levelColor: levelObj.color
            };
        });

        const listKey = type === 'global' ? 'globalList' : 'gradeList';
        this.setData({ [listKey]: formatted });
        if (this.data.isGuest) return;

        const cloudIds = formatted
            .map(u => u.avatarUrl)
            .filter(url => url && url.startsWith('cloud://'));

        if (cloudIds.length > 0) {
            try {
                const urlMap = await batchResolve([...new Set(cloudIds)]);
                if (!this.isCurrentRankSession(session)) return;
                const updates = {};
                formatted.forEach((u, i) => {
                    if (u.avatarUrl && urlMap[u.avatarUrl]) {
                        updates[`${listKey}[${i}].avatarUrl`] = urlMap[u.avatarUrl];
                    }
                });
                if (Object.keys(updates).length > 0) this.setData(updates);
            } catch (err) {
                console.error('Failed to resolve avatar URLs:', err);
            }
        }
    }
});
