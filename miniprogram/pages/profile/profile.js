const app = getApp();
const Navigation = require('../../utils/navigation');
const Session = require('../../utils/user-session');
const { profileDataMethods } = require('../../utils/profile-data');
const { beijingDate } = require('../../utils/beijing-date');
const Refresher = require('../../utils/refresher');
const { calcLevel, getLevelProgress, getNextLevelStars } = require('../../utils/level');
const { callFn } = require('../../utils/cloud');
const { badgeMethods } = require('../../utils/badge-manager');
const { checkinPanelMethods } = require('../../utils/checkin-panel');
const { safeSaveImageToPhotosAlbum } = require('../../utils/permission');

Page({
    data: {
        userInfo: null,
        levelInfo: null,

        isCheckingIn: false,
        showCheckinAnim: false,
        addedStars: 0,
        particleCount: 12,

        activeTab: 'history',
        badgeSortMode: 'date',
        badgeSortAsc: false,
        pointsHistory: [],
        badgesList: [],
        historyLoading: true,
        badgesLoading: true,
        historyError: false,
        badgesError: false,
        profileError: false,
        isRefreshing: false,
        refresherThreshold: 90,
        badgeOpening: false,

        showQrModal: false,
        qrReady: false,
        qrSaving: false,
        qrValue: '',
        theme: 'light',

        calendarDays: [],
        calendarStreak: 0,
        calendarLoading: false,
        calendarError: false,
        calendarYear: 0,
        calendarMonth: 0,
        calendarToday: '',
        dataReady: false,

        isActiveAdmin: false,
        showCheckinPanel: false,
        showScanOverlay: false,
        scanFlashOn: false,
        checkinScannedList: [],
        checkinActivityId: '',
        checkinActivityTitle: '',
        checkinActivityOptions: [],
        checkinSubmitting: false
    },

    ...profileDataMethods,

    onLoad() {
        this._disposed = false;
        this._visible = true;
        this._profileStartedAt = Date.now();
        this._animationBindings = [];
        this._animationTimers = new Set();
        const today = beijingDate();
        const appBaseInfo = wx.getAppBaseInfo();
        this.setData({
            theme: appBaseInfo.theme || 'light',
            statusBarHeight: app.globalData.statusBarHeight,
            navBarHeight: app.globalData.navBarHeight,
            refresherThreshold: Refresher.threshold(),
            calendarYear: today.year, calendarMonth: today.month, calendarToday: today.day,
            particleCount: app.globalData.isLowEnd ? 6 : 12
        });
        this._themeHandler = res => { if (!this._disposed) this.setData({ theme: res.theme || 'light' }); };
        wx.onThemeChange(this._themeHandler);
        return this.initData({ initial: true });
    },

    onAvatarError() {
        if (this.data.avatarUrl !== '/images/zhanwei.png') this.setData({ avatarUrl: '/images/zhanwei.png' });
    },

    onShow() {
        this._visible = true;
        const today = beijingDate();
        const crossedDay = this.data.calendarToday && this.data.calendarToday !== today.day;
        this.setData({ calendarToday: today.day });
        if (!this._hasShown) { this._hasShown = true; return; }
        if (this._profileSession !== Session.version() || crossedDay || !this._lastRefreshAt || Date.now() - this._lastRefreshAt >= 30000) {
            return this.initData({ force: !!crossedDay });
        }
    },

    onHide() {
        this._visible = false;
        Refresher.dispose(this, '_pullProfile', '#refresher-icon-profile');
        this._clearTransientAnimations();
        if (this._qrGenerating) this.onCloseQrModal();
    },

    async onPullDownRefresh() {
        try { await this.onProfileRefresh(); }
        finally { wx.stopPullDownRefresh(); }
    },

    onPulling(e) { Refresher.pull(this, '_pullProfile', '#refresher-icon-profile', e); },

    onRestore() { Refresher.settle(this, '_pullProfile'); },

    _scheduleAnimation(callback, delay) {
        const timers = this._animationTimers || (this._animationTimers = new Set());
        const timer = setTimeout(() => {
            timers.delete(timer);
            if (!this._disposed && this._visible) callback();
        }, delay);
        timers.add(timer);
        return timer;
    },

    _bindAnimation(selector, updater, onBound) {
        const version = this._animationVersion || 0;
        (this._animationBindings || (this._animationBindings = [])).push(selector);
        this.applyAnimatedStyle(selector, updater, {}, result => {
            if (!this._disposed && this._visible && version === (this._animationVersion || 0) && onBound) onBound();
            else if (result && result.styleId != null) this.clearAnimatedStyle(selector, [result.styleId]);
        });
    },

    _clearCheckinAnimation() {
        this._animationVersion = (this._animationVersion || 0) + 1;
        (this._animationTimers || []).forEach(timer => clearTimeout(timer));
        if (this._animationTimers) this._animationTimers.clear();
        (this._animationBindings || []).forEach(selector => {
            try { if (this.clearAnimatedStyle) this.clearAnimatedStyle(selector, []); } catch (e) { }
        });
        this._animationBindings = [];
        if (!this._disposed) this.setData({ showCheckinAnim: false });
    },

    _clearTransientAnimations() {
        this._clearCheckinAnimation();
        this._disposeBadgeAnimation();
        if (!this._disposed) this.setData({ showBadgeModal: false, selectedBadge: null, badgeOpening: false });
    },

    onAvatarTap() {
        if (!this.data.userInfo || !this.data.userInfo.email) {
            Navigation.switchSection('subpkg/login/login');
        }
    },

    switchTab(e) {
        const tab = e.currentTarget.dataset.tab;
        this.setData({ activeTab: tab });
    },

    ...badgeMethods,

    async onCheckIn() {
        if (this.data.isCheckingIn) return;

        const user = this.data.userInfo;
        if (!user || !user.email || !Session.read()) return;
        const session = Session.version();
        const isCurrent = () => !this._disposed && Session.isCurrent(session);

        const toBeijingDateStr = (date) => {
            const d = new Date(date.getTime() + 8 * 60 * 60 * 1000);
            return d.toISOString().slice(0, 10);
        };
        const last = user.lastCheckin ? new Date(user.lastCheckin) : null;
        const now = new Date();
        if (last && toBeijingDateStr(last) === toBeijingDateStr(now)) {
            wx.showToast({ title: '今日已拾星，明天再来看看吧', icon: 'none' });
            return;
        }

        this.setData({ isCheckingIn: true });

        try {
            const res = await callFn('checkin');
            if (!isCurrent()) return;
            if (res.result.code === 0) {
                const starsGot = res.result.newStars;

                const newStars = (user.stars || 0) + starsGot;
                const newCurrent = (user.currentStars || 0) + starsGot;
                const newUser = {
                    ...user,
                    stars: newStars,
                    currentStars: newCurrent,
                    lastCheckin: new Date().getTime()
                };

                this._profileRequest = (this._profileRequest || 0) + 1;
                Session.commit(newUser, session);

                this.setData({
                    userInfo: newUser,
                    levelInfo: calcLevel(newStars),
                    levelProgress: getLevelProgress(newStars),
                    nextLevelStars: getNextLevelStars(newStars),
                    addedStars: starsGot,
                    isCheckingIn: false,
                    showCheckinAnim: this._visible
                }, () => wx.nextTick(() => {
                    if (isCurrent() && this._visible && this.data.showCheckinAnim) this._playCheckinParticles(starsGot);
                }));
                this._scheduleAnimation(() => {
                    this._clearCheckinAnimation();
                }, 2000);

                await this.initData({ force: true });
            } else {
                wx.showToast({ title: res.result.msg || '拾星失败', icon: 'none' });
                await this.initData({ force: true });
            }
        } catch (err) {
            if (!isCurrent()) return;
            wx.showToast({ title: '网络异常，请刷新确认拾星结果', icon: 'none' });
            console.error(err);
            await this.initData({ force: true });
        } finally {
            if (isCurrent()) this.setData({ isCheckingIn: false });
        }
    },

    _playCheckinParticles(starsGot) {
        try {
            const { shared, timing } = wx.worklet;

            const particleCount = this.data.particleCount;
            for (let i = 0; i < particleCount; i++) {
                const angle = (i / particleCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
                const dist = 60 + Math.random() * 70;
                const targetX = Math.cos(angle) * dist;
                const targetY = Math.sin(angle) * dist;
                const rotation = Math.random() * 120 - 60;

                const x = shared(0);
                const y = shared(0);
                const opacity = shared(1);
                const scale = shared(0.3);

                this._bindAnimation(`#particle-${i}`, () => {
                    'worklet';
                    return {
                        transform: `translate(${x.value}px, ${y.value}px) scale(${scale.value}) rotate(${rotation}deg)`,
                        opacity: opacity.value
                    };
                }, () => {
                    x.value = timing(targetX, { duration: 800 });
                    y.value = timing(targetY, { duration: 800 });
                    scale.value = timing(1, { duration: 400 });
                    opacity.value = timing(0, { duration: 1000 });
                });
            }

            const floatY = shared(10);
            const floatOp = shared(0);
            const floatScale = shared(0.5);

            this._bindAnimation('#checkin-float-num', () => {
                'worklet';
                return {
                    transform: `translateY(${floatY.value}px) scale(${floatScale.value})`,
                    opacity: floatOp.value
                };
            }, () => {
                floatY.value = timing(-60, { duration: 1200 });
                floatOp.value = timing(1, { duration: 200 });
                floatScale.value = timing(1.3, { duration: 300 });
                this._scheduleAnimation(() => { floatOp.value = timing(0, { duration: 400 }); }, 800);
            });
        } catch (err) {
            console.warn('Worklet checkin particle fallback:', err);
        }
    },

    async onShowQr() {
        if (this._qrGenerating || this.data.qrSaving) return;
        const user = this.data.userInfo;
        const rawData = user && (user.studentId || (user.email || '').split('@')[0]);
        if (!/^\d{10}$/.test(rawData || '')) {
            wx.showToast({ title: '未能获取有效学号', icon: 'none' });
            return;
        }
        this._qrGenerating = true;
        const session = Session.version();
        const generation = this._qrGeneration = (this._qrGeneration || 0) + 1;
        const isCurrent = () => !this._disposed && Session.isCurrent(session) && generation === this._qrGeneration;
        wx.showLoading({ title: '生成星码中...' });
        try {
            const res = await callFn('cryptoStarCode', { action: 'encrypt', payload: rawData });
            if (!isCurrent()) return;
            if (!res.result || res.result.code !== 0) throw new Error((res.result || {}).msg || '星码生成失败');
            await new Promise(resolve => this.setData({ showQrModal: true, qrReady: false, qrValue: res.result.data }, resolve));
            await new Promise(resolve => wx.nextTick(resolve));
            const canvas = await this._waitForQr((resolve, reject) => {
                wx.createSelectorQuery().in(this).select('#myQrcode').fields({ node: true, size: true }).exec(nodes => {
                    if (nodes && nodes[0] && nodes[0].node) resolve(nodes[0].node);
                    else reject(new Error('二维码画布未准备好，请重新打开'));
                });
            }, 2500, '二维码画布未就绪，请重新打开');
            if (!isCurrent() || !this.data.showQrModal) return;
            const renderer = require('weapp-qrcode-canvas-2d');
            const draw = typeof renderer === 'function' ? renderer : renderer.default;
            await this._waitForQr((resolve, reject) => {
                Promise.resolve(draw({ canvas, canvasId: 'myQrcode', width: 200, padding: 16,
                    background: '#ffffff', foreground: '#1a1a1a', text: res.result.data })).then(resolve, reject);
            }, 5000, '二维码绘制超时，请重新打开');
            if (isCurrent() && this.data.showQrModal) {
                this._qrCanvas = canvas;
                this.setData({ qrReady: true });
            }
        } catch (err) {
            if (isCurrent()) {
                if (this._qrGenerating) wx.hideLoading();
                this._qrGenerating = false;
                this.setData({ showQrModal: false, qrReady: false });
                wx.showToast({ title: err.message || '星码生成失败，请重试', icon: 'none' });
            }
        } finally {
            if (generation === this._qrGeneration) {
                if (this._qrGenerating) wx.hideLoading();
                this._qrGenerating = false;
            }
        }
    },

    onCloseQrModal() {
        if (this.data.qrSaving) return;
        this._cancelQrGeneration();
        this.setData({ showQrModal: false, qrReady: false });
    },

    _waitForQr(executor, timeout, message) {
        return new Promise((resolve, reject) => {
            let settled = false;
            const finish = (error, value) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                if (this._cancelQrWait === cancel) this._cancelQrWait = null;
                if (error) reject(error); else resolve(value);
            };
            const cancel = () => finish(new Error('QR_CANCELLED'));
            const timer = setTimeout(() => finish(new Error(message)), timeout);
            this._cancelQrWait = cancel;
            try { executor(value => finish(null, value), error => finish(error)); }
            catch (error) { finish(error); }
        });
    },

    _cancelQrGeneration() {
        this._qrGeneration = (this._qrGeneration || 0) + 1;
        if (this._cancelQrWait) this._cancelQrWait();
        if (this._qrGenerating) wx.hideLoading();
        this._qrGenerating = false;
        this._qrCanvas = null;
    },

    async onSaveQrCode() {
        if (!this.data.qrReady || this.data.qrSaving || !this._qrCanvas) return;
        this.setData({ qrSaving: true });
        const session = Session.version();
        const generation = this._qrGeneration;
        const isCurrent = () => !this._disposed && Session.isCurrent(session) && generation === this._qrGeneration && this.data.showQrModal;
        try {
            const image = await new Promise((resolve, reject) => wx.canvasToTempFilePath({
                canvas: this._qrCanvas, fileType: 'png', quality: 1, success: resolve, fail: reject
            }));
            if (isCurrent()) await safeSaveImageToPhotosAlbum(image.tempFilePath, isCurrent);
        } catch (err) {
            if (isCurrent()) wx.showToast({ title: '二维码导出失败，请重试', icon: 'none' });
        } finally {
            if (isCurrent()) this.setData({ qrSaving: false });
        }
    },

    onUnload() {
        this._disposed = true;
        Refresher.dispose(this, '_pullProfile', '#refresher-icon-profile');
        this._clearTransientAnimations();
        this._profileRequest = (this._profileRequest || 0) + 1;
        this._calendarRequest = (this._calendarRequest || 0) + 1;
        this._cancelQrGeneration();
        if (this._cancelShareImage) this._cancelShareImage();
        this._qrCanvas = null;
        if (this._themeHandler && wx.offThemeChange) wx.offThemeChange(this._themeHandler);
    },

    onLogout() {
        wx.showModal({
            title: '退出登录',
            content: '确定要退出当前账号吗？',
            confirmColor: '#E53E3E',
            success: (res) => {
                if (res.confirm) {
                    if (this._disposed) return;
                    Session.logout();

                    this.initData();

                    wx.showToast({
                        title: '已退出登录',
                        icon: 'success'
                    });
                }
            }
        });
    },

    generateShareImage() {
        if (this._shareJob) return this._shareJob.promise;
        if (!this._shareImageDirty && this._shareImagePath) return Promise.resolve(this._shareImagePath);
        if (!Session.read() || this._disposed) return Promise.resolve('');
        const session = Session.version();
        const job = { session };
        job.promise = new Promise(resolve => { job.resolve = resolve; });
        job.isCurrent = () => this._shareJob === job && !this._disposed && Session.isCurrent(session);
        job.finish = path => {
            if (this._shareJob !== job) return;
            const current = job.isCurrent();
            clearTimeout(job.timer);
            this._shareJob = null;
            if (current && path) {
                this._shareImagePath = path;
                this._shareImageDirty = false;
            }
            if (!this._disposed) this.setData({ needShareCanvas: false });
            job.resolve(current ? path || '' : '');
        };
        this._shareJob = job;

        job.timer = setTimeout(() => job.finish(''), 2800);
        this.setData({ needShareCanvas: true }, () => wx.nextTick(() => {
            if (!job.isCurrent()) return job.finish('');
            try { this._drawShareImage(job); }
            catch (error) { job.finish(''); }
        }));
        return job.promise;
    },

    _cancelShareImage() {
        if (this._shareJob) this._shareJob.finish('');
    },

    _drawShareImage(job) {
        const user = this.data.userInfo;
        const level = this.data.levelInfo;
        const badges = (this.data.badgesList || []).filter(b => b.isOwned);
        if (!user || !user.email) return job.finish('');

        const query = wx.createSelectorQuery().in(this);
        query.select('#shareCanvas')
            .fields({ node: true, size: true })
            .exec((res) => {
                if (!job.isCurrent()) return;
                if (!res || !res[0] || !res[0].node) {
                    console.warn('Share canvas not found');
                    return job.finish('');
                }

                const canvas = res[0].node;
                const ctx = canvas.getContext('2d');
                const W = 500;
                const H = 400;
                const dpr = wx.getWindowInfo().pixelRatio || 2;
                canvas.width = W * dpr;
                canvas.height = H * dpr;
                ctx.scale(dpr, dpr);

                const bgGrad = ctx.createLinearGradient(0, 0, W * 0.3, H);
                bgGrad.addColorStop(0, '#080E1A');
                bgGrad.addColorStop(0.4, '#0D1B2A');
                bgGrad.addColorStop(0.7, '#1B2838');
                bgGrad.addColorStop(1, '#162030');
                ctx.fillStyle = bgGrad;
                ctx.fillRect(0, 0, W, H);

                ctx.save();
                const drawGlow = (cx, cy, r, color, alpha) => {
                    ctx.globalAlpha = alpha;
                    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
                    g.addColorStop(0, color);
                    g.addColorStop(1, 'transparent');
                    ctx.fillStyle = g;
                    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
                };
                drawGlow(60, 50, 180, '#07C160', 0.12);
                drawGlow(W - 60, H - 80, 160, '#FFB800', 0.10);
                drawGlow(W / 2, 30, 200, '#5B6AF5', 0.06);
                ctx.restore();

                ctx.save();
                const starPositions = [
                    [35, 20, 1.2], [120, 12, 0.8], [380, 25, 1.0], [450, 60, 0.6],
                    [30, 180, 0.7], [460, 150, 0.9], [200, 8, 0.5], [340, 380, 0.8],
                    [70, 370, 0.6], [480, 300, 1.0], [250, 385, 0.5], [420, 200, 0.7]
                ];
                starPositions.forEach(([sx, sy, sa]) => {
                    ctx.globalAlpha = sa * 0.5;
                    ctx.fillStyle = '#FFF';
                    ctx.beginPath();
                    ctx.arc(sx, sy, 1.2, 0, Math.PI * 2);
                    ctx.fill();
                });
                ctx.restore();

                this._drawRoundRect(ctx, 20, 20, W - 40, 90, 16);
                ctx.fillStyle = 'rgba(255,255,255,0.06)';
                ctx.fill();
                ctx.strokeStyle = 'rgba(255,255,255,0.08)';
                ctx.lineWidth = 1;
                ctx.stroke();

                const avatarX = 70, avatarY = 65, avatarR = 32;
                ctx.save();
                ctx.beginPath();
                ctx.arc(avatarX, avatarY, avatarR + 4, 0, Math.PI * 2);
                const ringGrad = ctx.createLinearGradient(avatarX - avatarR, avatarY - avatarR, avatarX + avatarR, avatarY + avatarR);
                ringGrad.addColorStop(0, 'rgba(7, 193, 96, 0.6)');
                ringGrad.addColorStop(0.5, 'rgba(91, 106, 245, 0.5)');
                ringGrad.addColorStop(1, 'rgba(255, 184, 0, 0.6)');
                ctx.strokeStyle = ringGrad;
                ctx.lineWidth = 2.5;
                ctx.stroke();
                ctx.beginPath();
                ctx.arc(avatarX, avatarY, avatarR, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(255,255,255,0.1)';
                ctx.fill();
                ctx.clip();

                const avatarSrc = this.data.avatarUrl || '/images/zhanwei.png';
                const avatarImg = canvas.createImage();
                avatarImg.onload = () => {
                    if (!job.isCurrent()) return;
                    ctx.drawImage(avatarImg, avatarX - avatarR, avatarY - avatarR, avatarR * 2, avatarR * 2);
                    ctx.restore();
                    this._drawShareContent(ctx, canvas, W, H, user, level, badges, job);
                };
                avatarImg.onerror = () => {
                    if (!job.isCurrent()) return;
                    ctx.restore();
                    this._drawShareContent(ctx, canvas, W, H, user, level, badges, job);
                };
                avatarImg.src = avatarSrc;
            });
    },

    _drawRoundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.arcTo(x + w, y, x + w, y + r, r);
        ctx.lineTo(x + w, y + h - r);
        ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
        ctx.lineTo(x + r, y + h);
        ctx.arcTo(x, y + h, x, y + h - r, r);
        ctx.lineTo(x, y + r);
        ctx.arcTo(x, y, x + r, y, r);
        ctx.closePath();
    },

    _drawShareContent(ctx, canvas, W, H, user, level, badges, job) {
        ctx.textBaseline = 'middle';

        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 20px -apple-system, sans-serif';
        const nickname = user.nickname || '星际旅客';
        ctx.fillText(nickname, 115, 52);

        if (level) {
            const lvText = level.label;
            const lvX = 115 + ctx.measureText(nickname).width + 10;
            const lvW = ctx.measureText(lvText).width + 18;
            ctx.fillStyle = level.color;
            this._drawRoundRect(ctx, lvX, 42, lvW, 20, 10);
            ctx.fill();
            ctx.fillStyle = '#FFF';
            ctx.font = 'bold 12px -apple-system, sans-serif';
            ctx.fillText(lvText, lvX + 9, 52);
        }

        const badgeCount = badges.length;
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.font = '13px -apple-system, sans-serif';
        ctx.fillText(`${user.stars || 0} 颗星辰  ·  ${badgeCount} 枚徽章`, 115, 78);

        const statsY = 130;
        const cardW = (W - 40 - 24) / 3;
        const cardH = 70;
        const statsData = [
            { label: '星辰总数', value: String(user.stars || 0), color: '#07C160' },
            { label: '成就徽章', value: String(badgeCount), color: '#5B6AF5' },
            { label: '当前等级', value: level ? level.label : 'LV1', color: level ? level.color : '#909090' }
        ];

        statsData.forEach((stat, i) => {
            const cx = 20 + i * (cardW + 12);
            this._drawRoundRect(ctx, cx, statsY, cardW, cardH, 12);
            ctx.fillStyle = 'rgba(255,255,255,0.05)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.08)';
            ctx.lineWidth = 0.5;
            ctx.stroke();

            ctx.fillStyle = stat.color;
            ctx.font = 'bold 22px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(stat.value, cx + cardW / 2, statsY + 28);

            ctx.fillStyle = 'rgba(255,255,255,0.4)';
            ctx.font = '11px -apple-system, sans-serif';
            ctx.fillText(stat.label, cx + cardW / 2, statsY + 54);
            ctx.textAlign = 'left';
        });

        const badgeSectionY = 225;
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.font = '12px -apple-system, sans-serif';
        ctx.fillText('成就展柜', 28, badgeSectionY);

        const maxBadges = Math.min(badges.length, 5);
        const badgeSize = 56;
        const badgeGap = 14;
        const totalBadgeW = maxBadges * badgeSize + (maxBadges - 1) * badgeGap;
        const badgeStartX = (W - totalBadgeW) / 2;
        const badgeY = badgeSectionY + 20;
        let loadedCount = 0;

        const rarityRingColors = {
            1: '#2ECC71', 2: '#3498DB', 3: '#9B59B6', 4: '#F1C40F'
        };

        const finishCard = () => {
            if (!job.isCurrent()) return;

            ctx.strokeStyle = 'rgba(255,255,255,0.06)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(40, H - 60);
            ctx.lineTo(W - 40, H - 60);
            ctx.stroke();

            ctx.fillStyle = 'rgba(255,255,255,0.25)';
            ctx.font = '11px -apple-system, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('职涯星管家', W / 2, H - 38);
            ctx.fillStyle = 'rgba(255,255,255,0.40)';
            ctx.font = '13px -apple-system, sans-serif';
            ctx.fillText('收集星辰 · 解锁成就 · 开启星际旅程', W / 2, H - 18);
            ctx.textAlign = 'left';

            wx.canvasToTempFilePath({
                canvas,
                x: 0, y: 0,
                width: canvas.width, height: canvas.height,
                destWidth: canvas.width, destHeight: canvas.height,
                fileType: 'jpg', quality: 0.92,
                success: res => job.finish(res.tempFilePath),
                fail: err => { console.warn('Share image export failed', err); job.finish(''); }
            });
        };

        if (maxBadges === 0) {
            ctx.fillStyle = 'rgba(255,255,255,0.25)';
            ctx.font = '14px -apple-system, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('尚未获得徽章，快去参加活动吧', W / 2, badgeY + badgeSize / 2);
            ctx.textAlign = 'left';
            finishCard();
            return;
        }

        for (let i = 0; i < maxBadges; i++) {
            const badge = badges[i];
            const bx = badgeStartX + i * (badgeSize + badgeGap);
            const by = badgeY;
            const bcx = bx + badgeSize / 2;
            const bcy = by + badgeSize / 2;

            ctx.save();
            ctx.beginPath();
            ctx.arc(bcx, bcy, badgeSize / 2 + 3, 0, Math.PI * 2);
            ctx.strokeStyle = rarityRingColors[badge.rarity] || 'rgba(255,255,255,0.2)';
            ctx.lineWidth = 2;
            ctx.globalAlpha = 0.7;
            ctx.stroke();
            ctx.restore();

            ctx.beginPath();
            ctx.arc(bcx, bcy, badgeSize / 2, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255,255,255,0.06)';
            ctx.fill();

            const badgeImg = canvas.createImage();
            badgeImg.onload = () => {
                if (!job.isCurrent()) return;
                ctx.save();
                ctx.beginPath();
                ctx.arc(bcx, bcy, badgeSize / 2 - 1, 0, Math.PI * 2);
                ctx.clip();
                ctx.drawImage(badgeImg, bx + 1, by + 1, badgeSize - 2, badgeSize - 2);
                ctx.restore();

                ctx.fillStyle = 'rgba(255,255,255,0.6)';
                ctx.font = '10px -apple-system, sans-serif';
                ctx.textAlign = 'center';
                const name = (badge.name || '').length > 4 ? badge.name.substring(0, 4) + '..' : badge.name;
                ctx.fillText(name, bcx, by + badgeSize + 16);
                ctx.textAlign = 'left';

                loadedCount++;
                if (loadedCount >= maxBadges) finishCard();
            };
            badgeImg.onerror = () => {
                if (!job.isCurrent()) return;
                loadedCount++;
                if (loadedCount >= maxBadges) finishCard();
            };
            badgeImg.src = badge.imgUrl || '/images/zhanwei.png';
        }

        if (badges.length > 5) {
            const moreX = badgeStartX + maxBadges * (badgeSize + badgeGap) + 8;
            ctx.fillStyle = 'rgba(255,255,255,0.35)';
            ctx.font = 'bold 16px -apple-system, sans-serif';
            ctx.fillText(`+${badges.length - 5}`, moreX, badgeY + badgeSize / 2);
        }
    },

    onShareAppMessage() {
        const user = this.data.userInfo;
        const level = this.data.levelInfo;
        const badgeCount = (this.data.badgesList || []).filter(b => b.isOwned).length;

        let title = '✨ 来职涯星管家一起收集星辰吧！';
        if (user && user.email) {
            title = `🌟 ${user.nickname} · ${level ? level.label : 'LV1'} · ${user.stars || 0}星辰 · ${badgeCount}枚徽章`;
        }

        return {
            title,
            path: '/pages/activity/activity',
            imageUrl: this._shareImageDirty ? '' : this._shareImagePath || '',
            promise: this.generateShareImage().then(imageUrl => ({ title, path: '/pages/activity/activity', imageUrl }))
        };
    },

    onShareTimeline() {
        const user = this.data.userInfo;
        const level = this.data.levelInfo;
        const badgeCount = (this.data.badgesList || []).filter(b => b.isOwned).length;

        let title = '职涯星管家 · 你的星际成长档案';
        if (user && user.email) {
            title = `${user.nickname} · ${level ? level.label : 'LV1'} · 已解锁${badgeCount}枚成就`;
        }

        return {
            title,
            query: '',
            imageUrl: this._shareImageDirty ? '' : this._shareImagePath || '',
            promise: this.generateShareImage().then(imageUrl => ({ title, query: '', imageUrl }))
        };
    },

    ...checkinPanelMethods,

    preventEvent() { }
});
