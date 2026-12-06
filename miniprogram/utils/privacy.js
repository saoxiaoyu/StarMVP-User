let initialized = false;
let presenter = null;
const pending = new Set();

function init() {
    if (initialized || !wx.onNeedPrivacyAuthorization) return;
    initialized = true;
    wx.onNeedPrivacyAuthorization((resolve) => {
        pending.add(resolve);
        if (presenter) presenter();
    });
}

function attach(handler) {
    init();
    presenter = handler;
    if (pending.size) handler();
}

function detach(handler) {
    if (presenter === handler) presenter = null;
}

function settle(agreed) {
    const callbacks = Array.from(pending);
    pending.clear();
    callbacks.forEach(resolve => {
        try {
            resolve({ event: agreed ? 'agree' : 'disagree', buttonId: agreed ? 'agree-btn' : 'disagree-btn' });
        } catch (e) { console.warn('Privacy resolution failed', e); }
    });
}

module.exports = { init, attach, detach, settle };
