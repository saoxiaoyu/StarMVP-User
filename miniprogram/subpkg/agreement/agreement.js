const app = getApp();
const Navigation = require('../../utils/navigation');

Page({
    data: {},
    onLoad(options = {}) {
        this.setData({
            statusBarHeight: app.globalData.statusBarHeight,
            navBarHeight: app.globalData.navBarHeight
        });
        app.globalData.hasReadAgreement = true;
    },
    onNavBack() {
        Navigation.back();
    }
});
