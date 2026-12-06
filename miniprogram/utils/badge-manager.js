function sortBadges(list, mode, asc) {
    const sorted = [...list];
    const dir = asc ? 1 : -1;
    sorted.sort((a, b) => {

        if (a.isOwned && !b.isOwned) return -1;
        if (!a.isOwned && b.isOwned) return 1;
        if (!a.isOwned && !b.isOwned) return 0;

        if (mode === 'rarity') {
            const rarityA = a.rarity || 0;
            const rarityB = b.rarity || 0;
            if (rarityB !== rarityA) return (rarityB - rarityA) * dir;
            const dateA = a.earnedAt ? new Date(a.earnedAt.replace(/\//g, '-')).getTime() : 0;
            const dateB = b.earnedAt ? new Date(b.earnedAt.replace(/\//g, '-')).getTime() : 0;
            return dateB - dateA;
        }

        const dateA = a.earnedAt ? new Date(a.earnedAt.replace(/\//g, '-')).getTime() : 0;
        const dateB = b.earnedAt ? new Date(b.earnedAt.replace(/\//g, '-')).getTime() : 0;
        return (dateB - dateA) * dir;
    });
    return sorted;
}

const badgeMethods = {
    _sortBadges: sortBadges,

    switchBadgeSort(e) {
        const mode = e.currentTarget.dataset.mode;
        let asc = this.data.badgeSortAsc;

        if (mode === this.data.badgeSortMode) {
            asc = !asc;
        } else {
            asc = false;
        }

        const source = this._unsortedBadges || this.data.badgesList;
        const sorted = sortBadges(source, mode, asc);
        this.setData({ badgeSortMode: mode, badgeSortAsc: asc, badgesList: sorted });
    },

    onBadgeClick(e) {
        const item = e.currentTarget.dataset.item;
        this._disposeBadgeAnimation();
        const version = this._badgeVersion;
        this.setData({
            selectedBadge: item,
            showBadgeModal: true,
            badgeOpening: true
        }, () => wx.nextTick(() => {
            if (!this._disposed && this._visible && version === this._badgeVersion && this.data.showBadgeModal) {
                this._playBadgeModalSpring(version);
            }
        }));
    },

    _playBadgeModalSpring(version) {
        try {
            const { shared, spring, timing } = wx.worklet;
            const scale = shared(0.85);
            const opacity = shared(0);
            const mask = shared(0);
            this._badgeMotion = { scale, opacity, mask };
            let bindings = 0;
            const bound = (selector, result) => {
                if (this._disposed || version !== this._badgeVersion || !this._visible || this._badgeClosing) {
                    if (result && result.styleId != null) this.clearAnimatedStyle(selector, [result.styleId]);
                    return;
                }
                if (++bindings !== 2) return;
                this.setData({ badgeOpening: false });
                scale.value = spring(1, { damping: 12, stiffness: 180 });
                opacity.value = timing(1, { duration: 200 });
                mask.value = timing(1, { duration: 200 });
            };
            this.applyAnimatedStyle('#badge-modal', () => {
                'worklet';
                return {
                    transform: `scale(${scale.value})`,
                    opacity: opacity.value
                };
            }, {}, result => bound('#badge-modal', result));
            this.applyAnimatedStyle('#badge-mask', () => {
                'worklet';
                return { opacity: mask.value };
            }, {}, result => bound('#badge-mask', result));
        } catch (err) {
            this._disposeBadgeAnimation();
            this.setData({ badgeOpening: false });
            console.warn('Worklet badge modal fallback:', err);
        }
    },

    closeBadgeModal() {
        if (!this.data.showBadgeModal || this._badgeClosing) return;
        const version = this._badgeVersion;
        if (!this._badgeMotion || this.data.badgeOpening) return this._finishBadgeClose(version);
        this._badgeClosing = true;
        try {
            const { timing, runOnJS } = wx.worklet;
            const finish = this._finishBadgeClose.bind(this);
            const { scale, opacity, mask } = this._badgeMotion;
            scale.value = timing(0.94, { duration: 160 });
            opacity.value = timing(0, { duration: 160 });
            mask.value = timing(0, { duration: 160 }, finished => {
                'worklet';
                if (finished) runOnJS(finish)(version);
            });
        } catch (err) { this._finishBadgeClose(version); }
    },

    _finishBadgeClose(version) {
        if (this._disposed || version !== this._badgeVersion) return;
        this._disposeBadgeAnimation();
        this.setData({ showBadgeModal: false, selectedBadge: null, badgeOpening: false });
    },

    _disposeBadgeAnimation() {
        this._badgeVersion = (this._badgeVersion || 0) + 1;
        this._badgeClosing = false;
        if (this._badgeMotion) {
            Object.values(this._badgeMotion).forEach(value => {
                try { wx.worklet.cancelAnimation(value); } catch (e) { }
            });
            ['#badge-modal', '#badge-mask'].forEach(selector => {
                try { this.clearAnimatedStyle(selector, []); } catch (e) { }
            });
        }
        this._badgeMotion = null;
    },

    onBadgeImgError(e) {
        const index = e.currentTarget.dataset.index;
        if (index !== undefined) {
            this.setData({ [`badgesList[${index}].imgUrl`]: '/images/zhanwei.png' });
        }
    },

    onBadgeModalImgError() {
        this.setData({ 'selectedBadge.imgUrl': '/images/zhanwei.png' });
    }
};

module.exports = { sortBadges, badgeMethods };
