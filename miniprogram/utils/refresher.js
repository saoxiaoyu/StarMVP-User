function threshold() {
    const info = wx.getWindowInfo ? wx.getWindowInfo() : {};
    return Math.ceil(((info.windowWidth || 375) / 750) * 180);
}

function pull(page, field, selector, event) {
    if (page._disposed) return;
    if (!page[field]) {
        const distance = wx.worklet.shared(0);
        page[field] = distance;
        page.applyAnimatedStyle(selector, () => {
            'worklet';
            const y = distance.value;
            const scale = Math.min(1.15, Math.max(0.85, y / 75));
            return { transform: `scale(${scale}) rotate(${y * 2}deg)` };
        }, {}, result => {

            if (page[field] !== distance || page._disposed) {
                if (result && result.styleId != null) page.clearAnimatedStyle(selector, [result.styleId]);
            }
        });
    }
    page[field].value = Math.max(0, Number(event.detail.dy) || 0);
}

function settle(page, field, value = 0, duration = 300) {
    if (page[field]) page[field].value = wx.worklet.timing(value, { duration });
}

function dispose(page, field, selector) {
    if (!page[field]) return;
    wx.worklet.cancelAnimation(page[field]);
    page[field] = null;
    page.clearAnimatedStyle(selector, []);
}

module.exports = { threshold, pull, settle, dispose };
