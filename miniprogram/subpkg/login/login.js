const app = getApp();
const Cache = require('../../utils/cache');
const { emailDomain, isCampusEmail, parseEmail } = require('./email');
const { emailTutorialFileId } = require('../../config.local');
const { callFn } = require('../../utils/cloud');
const Navigation = require('../../utils/navigation');
const { downloadTutorial } = require('./tutorial');

Page({
    data: {
        tutorialLabel: '如何获取教育邮箱？',
        tutorialVisible: Boolean(emailTutorialFileId),
        emailPlaceholder: emailDomain ? '输入 @' + emailDomain + ' 邮箱' : '请输入教育邮箱',
        theme: 'light',
        avatarUrl: '',
        nickname: '',
        email: '',
        code: '',

        isSubmitting: false,
        isSendingCode: false,
        countdown: 0,
        isAgreed: false,

        requireManualStudentId: false,
        manualStudentId: '',
    },

    onLoad(options = {}) {
        this._initialImages = new Set();
        this._authReady = false;
        this._layoutReady = false;
        this.setData({
            statusBarHeight: app.globalData.statusBarHeight,
            navBarHeight: app.globalData.navBarHeight,
            theme: wx.getAppBaseInfo ? wx.getAppBaseInfo().theme : 'light'
        }, () => { this._layoutReady = true; this._prepareTutorial(); });
        if (app.globalData.userInfo) {
            const u = app.globalData.userInfo;
            this.setData({
                avatarUrl: u.avatarUrl || '',
                nickname: u.nickname || '',
                email: u.email || ''
            });
            this.checkEmailNeedManual(u.email || '');
        }
        Promise.resolve(app.globalData.launchDataReady).then(data => {
            if (this._disposed) return;
            this._authReady = !!data;
            this.setData({ tutorialVisible: Boolean(emailTutorialFileId) && !app.globalData.userInfo });
            this._prepareTutorial();
        });

    },

    onReady() {
        this._pageReady = true;
        wx.nextTick(() => this._prepareTutorial());
    },

    onInitialImageReady(e) {
        if (!this._initialImages) return;
        this._initialImages.add(e.currentTarget.dataset.resource);
        this._prepareTutorial();
    },

    onInitialImageError(e) {
        if (e.currentTarget.dataset.resource === 'avatar') this.onAvatarError();
        this.onInitialImageReady(e);
    },

    _prepareTutorial() {
        if (!emailTutorialFileId || this._disposed || !this._visible || !this._pageReady || !this._layoutReady ||
            !this._initialImages || this._initialImages.size < 2 || !this._authReady || app.globalData.userInfo) return;
        if (this._tutorialPath) {
            this._showTutorialIfRequested();
            return;
        }
        if (this._tutorialPromise || this._tutorialFailed) return;
        if (this._pendingPreview) this.setData({ tutorialLabel: '教程加载中…' });
        this._tutorialPromise = downloadTutorial(app.globalData.cloud).then(path => {
            if (this._disposed) return;
            this._tutorialPath = path;
            this.setData({ tutorialLabel: '如何获取教育邮箱？' });
            this._showTutorialIfRequested();
        }).catch(() => {
            if (this._disposed) return;
            this._tutorialFailed = true;
            this.setData({ tutorialLabel: '教程加载失败，点击重试' });
            this._pendingPreview = false;
        }).finally(() => { this._tutorialPromise = null; });
    },

    async onViewEmailTutorial() {
        if (!emailTutorialFileId || app.globalData.userInfo || this._previewing) return;
        this._pendingPreview = true;
        this._tutorialFailed = false;
        this.setData({ tutorialLabel: this._pageReady && this._authReady ? '教程加载中…' : '页面准备中…' });
        if (!this._authReady && !this._authRetry) {
            this._authRetry = true;
            try {
                await app.globalData.cloudReady;
                const data = await app.globalData.launchDataReady;
                this._authReady = !!data || !!(app.globalData.cloud && await app.fetchLaunchDataPromise());
                if (!this._authReady) throw new Error('暂时无法连接，请稍后重试');
            } catch (err) {
                if (!this._disposed) this.setData({ tutorialLabel: '网络不可用，点击重试' });
                this._pendingPreview = false;
            } finally { this._authRetry = false; }
        }
        this._prepareTutorial();
    },

    _showTutorialIfRequested() {
        if (!this._pendingPreview || !this._visible || this._disposed || app.globalData.userInfo || !this._tutorialPath) return;
        this._pendingPreview = false;
        this.setData({ tutorialLabel: '如何获取教育邮箱？' });
        this._previewing = true;
        wx.previewImage({
            current: this._tutorialPath, urls: [this._tutorialPath],
            fail: () => {
                this._tutorialPath = '';
                this._tutorialFailed = true;
                if (!this._disposed) this.setData({ tutorialLabel: '图片打开失败，点击重试' });
            },
            complete: () => { this._previewing = false; }
        });
    },

    onHide() {
        this._visible = false;
        this._pendingPreview = false;
    },

    onShow() {
        this._visible = true;
        this._prepareTutorial();
        if (wx.canIUse('hideHomeButton')) {
            wx.hideHomeButton();
        }
    },

    onChooseAvatar(e) {
        const { avatarUrl } = e.detail;
        if (avatarUrl) {
            this.setData({ avatarUrl });
        }
    },

    onNicknameInput(e) {
        const val = (e.detail.value || '').trim();
        if (val) {
            this.setData({ nickname: val });
        }
    },

    onNicknameBlur(e) {
        const val = (e.detail.value || '').trim();
        if (val && !this.data.nickname) {
            this.setData({ nickname: val });
        }
    },

    onResetNickname() {
        this.setData({ nickname: '' });
    },

    onInputEmail(e) {
        const email = e.detail.value.trim().toLowerCase();
        this.setData({ email });
        this.checkEmailNeedManual(email);
    },

    checkEmailNeedManual(email) {
        if (!email || !email.includes('@')) {
            this.setData({ requireManualStudentId: false });
            return;
        }

        if (isCampusEmail(email)) {
            const parsed = parseEmail(email);
            this.setData({ requireManualStudentId: !parsed });
        } else {
            this.setData({ requireManualStudentId: false });
        }
    },

    onInputManualStudentId(e) {
        this.setData({ manualStudentId: e.detail.value });
    },

    onInputCode(e) {
        this.setData({ code: e.detail.value });
    },

    async sendVerifyCode() {
        const { email } = this.data;
        if (!email || !isCampusEmail(email)) {
            wx.showToast({ title: emailDomain ? '请输入 @' + emailDomain + ' 邮箱' : '请先配置教育邮箱域名', icon: 'none' });
            return;
        }

        if (this.data.countdown > 0 || this.data.isSendingCode) return;

        this.setData({ isSendingCode: true });
        wx.showLoading({ title: '发送中...' });

        try {
            const res = await callFn('sendVerifyEmail', { email });
            if (res.result.code === 0) {
                wx.showToast({ title: '发送成功', icon: 'success' });
                this.startCountdown();
            } else {
                wx.showToast({ title: res.result.msg || '发送失败', icon: 'none' });
            }
        } catch (err) {
            console.error(err);
            wx.showToast({ title: '网络错误', icon: 'none' });
        } finally {
            this.setData({ isSendingCode: false });
            wx.hideLoading();
        }
    },

    startCountdown() {
        this.setData({ countdown: 60 });
        this.timer = setInterval(() => {
            if (this.data.countdown <= 1) {
                clearInterval(this.timer);
                this.setData({ countdown: 0 });
            } else {
                this.setData({ countdown: this.data.countdown - 1 });
            }
        }, 1000);
    },

    onUnload() {
        this._disposed = true;
        this._pendingPreview = false;
        if (this._loginTimer) clearTimeout(this._loginTimer);
        if (this.timer) clearInterval(this.timer);
    },

    async submitProfile() {
        if (this.data.isSubmitting || this._loginComplete) return;
        if (!this.data.isAgreed) {
            wx.showToast({ title: '请先阅读并同意服务协议及隐私指引', icon: 'none' });
            return;
        }

        const { avatarUrl, nickname, email, code, requireManualStudentId, manualStudentId } = this.data;

        if (!avatarUrl || !nickname || !email || !code) {
            wx.showToast({ title: '请填写完整信息', icon: 'none' });
            return;
        }

        if (!isCampusEmail(email)) {
            wx.showToast({ title: '邮箱格式不正确', icon: 'none' });
            return;
        }

        let finalStudentId = '';
        let finalGrade = '';

        if (requireManualStudentId) {
            const strId = String(manualStudentId || '').trim();
            if (!strId || isNaN(strId) || strId.length < 6) {
                wx.showToast({ title: '请输入有效的数字真实学号', icon: 'none' });
                return;
            }
            finalStudentId = strId;
            if (finalStudentId.length >= 4) {
                finalGrade = "20" + finalStudentId.substring(2, 4);
            }
        } else {
            const parsed = parseEmail(email);
            if (!parsed) {
                wx.showToast({ title: '邮箱前缀异常', icon: 'none' });
                return;
            }
            finalStudentId = parsed.studentId;
            finalGrade = parsed.grade;
        }

        this.executeRegistration(finalStudentId, finalGrade);
    },

    async executeRegistration(finalStudentId, finalGrade) {
        const { avatarUrl, nickname, email, code } = this.data;

        this.setData({ isSubmitting: true });
        wx.showLoading({ title: '验证中...' });

        try {
            let finalAvatarUrl = avatarUrl;
            if (avatarUrl && !avatarUrl.startsWith('cloud://')) {
                const cloudPath = `avatars/${finalStudentId || Date.now()}_${Math.floor(Math.random() * 1000)}.png`;
                if (!app.globalData.cloud) {
                    wx.showToast({ title: '云环境未准备好，请重试', icon: 'none' });
                    this.setData({ isSubmitting: false });
                    return;
                }
                const uploadRes = await app.globalData.cloud.uploadFile({
                    cloudPath: cloudPath,
                    filePath: avatarUrl,
                });
                if (this._disposed) return;
                finalAvatarUrl = uploadRes.fileID;
            }

            const payload = {
                email, code, nickname,
                avatarUrl: finalAvatarUrl,
                studentId: finalStudentId,
                grade: finalGrade
            };
            const res = await callFn('confirmVerify', payload);
            if (this._disposed) return;

            if (res.result.code === 0) {
                const userInfo = res.result.data && res.result.data.userInfo;
                if (!userInfo || !userInfo._id) throw new Error('账户信息未返回，请重新登录');
                require('../../utils/user-session').login(userInfo);
                this._loginComplete = true;
                Cache.remove('ladder_global_page1');

                wx.showToast({ title: '注册/登录成功' });
                this._pendingPreview = false;
                this._loginTimer = setTimeout(() => {
                    if (this._disposed) return;
                    if (getCurrentPages().length > 1) wx.navigateBack();
                    else wx.switchTab({ url: '/pages/profile/profile' });
                }, 800);
            } else {
                wx.showModal({ title: '验证未完成', content: res.result.msg || '未知的错误，请重试', showCancel: false });
            }
        } catch (err) {
            if (this._disposed) return;
            wx.showModal({ title: '网络连接失败', content: err.message || '请稍后重试', showCancel: false });
            console.error(err);
        } finally {
            if (!this._disposed) this.setData({ isSubmitting: false });
            wx.hideLoading();
        }
    },

    onAgreementChange(e) {
        if (!app.globalData.hasReadAgreement || !app.globalData.hasReadPrivacy) {
            this.setData({ isAgreed: false });
            return;
        }
        const agreed = e.detail.value.includes('agreed');
        this.setData({ isAgreed: agreed });
    },

    onAgreementBoxTap() {
        if (!app.globalData.hasReadAgreement || !app.globalData.hasReadPrivacy) {
            wx.showToast({ title: '请先点击并阅读完整《用户服务协议》与《隐私保护指引》', icon: 'none', duration: 3000 });
        }
    },

    goToUserAgreement() {
        wx.navigateTo({ url: '/subpkg/agreement/agreement' });
    },

    goToPrivacyPolicy() {
        wx.navigateTo({ url: '/subpkg/privacy/privacy' });
    },

    onAvatarError() {
        this.setData({ avatarUrl: '/images/zhanwei.png' });
    },

    preventEvent() { },

    onNavBack() {
        Navigation.back();
    }
});
