const { callFn } = require('./cloud');
const { safeScanCode } = require('./permission');

let _cachedScreenH = 0;
function _getScreenH() {
    if (_cachedScreenH) return _cachedScreenH;
    try {
        const sysInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
        _cachedScreenH = sysInfo.windowHeight || 800;
    } catch (e) {
        _cachedScreenH = 800;
    }
    return _cachedScreenH;
}

const checkinPanelMethods = {
    onOpenCheckinPanel() {
        this.setData({ showCheckinPanel: true });
        if (this.data.checkinActivityOptions.length === 0) {
            this.fetchActiveActivities();
        }
        setTimeout(() => this._playCheckinPanelAnim(), 50);
    },

    onCloseCheckinPanel() {
        this._hideCheckinPanelAnim(() => {
            this.setData({ showCheckinPanel: false });
        });
    },

    _playCheckinPanelAnim() {
        try {
            const { shared, timing } = wx.worklet;
            const screenH = _getScreenH();
            const panelY = shared(screenH);
            const maskOp = shared(0);

            this.applyAnimatedStyle('#checkin-panel-body', () => {
                'worklet';
                return { transform: `translateY(${panelY.value}px)` };
            });
            this.applyAnimatedStyle('#checkin-panel-mask', () => {
                'worklet';
                return { opacity: maskOp.value };
            });

            panelY.value = timing(0, { duration: 400 });
            maskOp.value = timing(1, { duration: 300 });
        } catch (err) {
            console.warn('Worklet checkin panel fallback:', err);
        }
    },

    _hideCheckinPanelAnim(cb) {
        try {
            const { shared, timing } = wx.worklet;
            const screenH = _getScreenH();
            const panelY = shared(0);
            const maskOp = shared(1);

            this.applyAnimatedStyle('#checkin-panel-body', () => {
                'worklet';
                return { transform: `translateY(${panelY.value}px)` };
            });
            this.applyAnimatedStyle('#checkin-panel-mask', () => {
                'worklet';
                return { opacity: maskOp.value };
            });

            panelY.value = timing(screenH, { duration: 350 });
            maskOp.value = timing(0, { duration: 300 });
            setTimeout(() => cb && cb(), 370);
        } catch (err) {
            cb && cb();
        }
    },

    async fetchActiveActivities() {
        try {
            const res = await callFn('getActivities', { offset: 0, limit: 50, activeOnly: true });
            if (res.result && res.result.code === 0) {
                this.setData({ checkinActivityOptions: res.result.data || [] });
            }
        } catch (err) {
            console.error('fetchActiveActivities error:', err);
        }
    },

    onCheckinActivityChange(e) {
        const idx = e.detail.value;
        const activity = this.data.checkinActivityOptions[idx];
        if (activity) {
            this.setData({
                checkinScannedList: [],
                checkinActivityId: activity._id,
                checkinActivityTitle: activity.title
            });
        }
    },

    async scanCheckinCode() {
        if (!this.data.checkinActivityId) {
            wx.showToast({ title: '请先选择活动', icon: 'none' });
            return;
        }

        try {
            const res = await safeScanCode({
                onlyFromCamera: false,
                scanType: ['qrCode']
            });

            const result = (res && res.result) || '';
            if (!result) return;

            wx.showLoading({ title: '解析星码...' });
            try {
                const decryptRes = await callFn('cryptoStarCode', { action: 'decrypt', payload: result });
                wx.hideLoading();

                if (decryptRes.result && decryptRes.result.code === 0) {
                    const { studentId, timestamp } = decryptRes.result.data;

                    if (!/^\d{10}$/.test(studentId)) {
                        wx.showToast({ title: '无效星码', icon: 'none' });
                        return;
                    }

                    const toBeijingDateStr = (ts) => {
                        const d = new Date(ts + 8 * 60 * 60 * 1000);
                        return d.toISOString().slice(0, 10);
                    };
                    const qrDate = toBeijingDateStr(timestamp);
                    const nowDate = toBeijingDateStr(Date.now());

                    if (qrDate !== nowDate) {
                        wx.showToast({ title: '星码已过期，请让对方重新生成', icon: 'none' });
                        return;
                    }

                    wx.vibrateShort({ type: 'medium' });

                    let list = this.data.checkinScannedList;
                    if (list.findIndex(item => item.studentId === studentId) === -1) {
                        const now = new Date();
                        const bj = new Date(now.getTime() + 8 * 60 * 60 * 1000);
                        const pad = n => String(n).padStart(2, '0');
                        const scanAt = `${bj.getUTCFullYear()}-${pad(bj.getUTCMonth() + 1)}-${pad(bj.getUTCDate())}|${pad(bj.getUTCHours())}:${pad(bj.getUTCMinutes())}:${pad(bj.getUTCSeconds())}`;

                        list.unshift({ studentId, scanAt });
                        this.setData({ checkinScannedList: list });
                        wx.showToast({ title: '✓ 已录入', icon: 'none' });
                    } else {
                        wx.showToast({ title: '重复录入', icon: 'none' });
                    }
                } else {
                    wx.showToast({ title: (decryptRes.result && decryptRes.result.msg) || '星码解析失败', icon: 'none' });
                }
            } catch (err) {
                wx.hideLoading();
                wx.showToast({ title: '网络异常', icon: 'none' });
                console.error('cryptoStarCode decrypt error', err);
            }
        } catch (scanErr) {
            if (!scanErr || !scanErr.isCancel) {
                console.warn('[CheckinPanel] Scan code failed:', scanErr);
            }
        }
    },

    removeCheckinScanned(e) {
        const idx = e.currentTarget.dataset.index;
        let list = this.data.checkinScannedList;
        list.splice(idx, 1);
        this.setData({ checkinScannedList: list });
    },

    clearCheckinScanned() {
        wx.showModal({
            title: '提示',
            content: '确认清空当前列表的所有已扫记录吗？',
            success: (res) => {
                if (res.confirm) {
                    this.setData({ checkinScannedList: [] });
                }
            }
        });
    },

    async submitCheckinQueue() {
        if (this.data.checkinSubmitting) return;

        const { checkinActivityId, checkinScannedList = [] } = this.data;
        if (!checkinActivityId) {
            wx.showToast({ title: '请选择关联活动', icon: 'none' });
            return;
        }
        if (!checkinScannedList || checkinScannedList.length === 0) {
            wx.showToast({ title: '暂无扫描记录', icon: 'none' });
            return;
        }

        wx.showModal({
            title: '确认提交审批？',
            content: '每位管理员对同一活动仅可提交一次。确认提交后，您将无法再为该活动录入其他人员。',
            confirmColor: '#07C160',
            success: async (modalRes) => {
                if (modalRes.confirm) {
                    this.setData({ checkinSubmitting: true });
                    wx.showLoading({ title: '校验与提交中...', mask: true });

                    try {
                        try {
                            const checkRes = await callFn('checkUserSubmissionExists', {
                                activityId: checkinActivityId
                            });
                            if (checkRes.result && checkRes.result.exists) {
                                wx.hideLoading();
                                wx.showModal({
                                    title: '已提交过名单',
                                    content: `你已于 ${checkRes.result.submittedAt} 为该活动提交过签到名单，每位活动管理员对同一活动仅可提交一次。`,
                                    showCancel: false
                                });
                                this.setData({ checkinSubmitting: false });
                                return;
                            }
                        } catch (checkErr) {
                            console.warn('查重云函数异常，跳过拦截', checkErr);
                        }

                        const res = await callFn('submitCheckinFromUser', {
                            activityId: checkinActivityId,
                            list: checkinScannedList
                        });

                        wx.hideLoading();

                        if (res.result && res.result.code === 0) {
                            wx.showModal({
                                title: '提交成功',
                                content: '签到名单已成功提交至超级管理员审批',
                                showCancel: false,
                                success: () => {
                                    this.setData({ checkinScannedList: [], showCheckinPanel: false });
                                }
                            });
                        } else if (res.result && res.result.code === -409) {
                            wx.showModal({ title: '提交失败', content: '您已为该活动提交过名单，无法重复提交。', showCancel: false });
                        } else {
                            wx.showModal({ title: '提交失败', content: (res.result && res.result.msg) || '未知错误', showCancel: false });
                        }
                    } catch (err) {
                        console.error('submitCheckinQueue error:', err);
                        wx.hideLoading();
                        wx.showModal({ title: '提交异常', content: err.message || '网络异常', showCancel: false });
                    } finally {
                        this.setData({ checkinSubmitting: false });
                    }
                }
            }
        });
    }
};

module.exports = { checkinPanelMethods };
