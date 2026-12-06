const { ads } = require('../config.local');
const { startupAdUnitId, endedActivityAdUnitId } = ads;

function getAdEnvironment() {
    try {
        if (typeof wx.canIUse !== 'function' || !wx.canIUse('ad-custom')) return '';
        if (typeof wx.getAccountInfoSync !== 'function') return '';
        const accountInfo = wx.getAccountInfoSync();
        const miniProgram = accountInfo && accountInfo.miniProgram;
        return (miniProgram && miniProgram.envVersion) || '';
    } catch (error) {
        return '';
    }
}

function supportsAdEnvironment() {
    const environment = getAdEnvironment();
    return environment === 'trial' || environment === 'release';
}

function canUseStartupAd() {
    return Boolean(startupAdUnitId) && supportsAdEnvironment();
}

function canUseEndedActivityAd() {
    return Boolean(endedActivityAdUnitId) && supportsAdEnvironment();
}

module.exports = { startupAdUnitId, endedActivityAdUnitId, canUseStartupAd, canUseEndedActivityAd };
