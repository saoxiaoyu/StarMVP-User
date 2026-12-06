const config = require('./config.local');
const Cache = require('./utils/cache');
const { convertCloudUrls, callFn } = require('./utils/cloud');
const Session = require('./utils/user-session');
const Privacy = require('./utils/privacy');
const { ACTIVITY_CACHE_KEY } = require('./utils/activity');

const STARTUP_AD_SCENES = new Set([1001, 1005, 1023, 1089, 1090, 1106]);

function checkAppUpdate() {
  if (!wx.canIUse || !wx.canIUse('getUpdateManager')) return;
  try {
    const updateManager = wx.getUpdateManager();
    updateManager.onCheckForUpdate((res) => {
      if (res && res.hasUpdate) {
        console.log('[UpdateManager] New version detected');
      }
    });
    updateManager.onUpdateReady(() => {
      wx.showModal({
        title: '更新提示',
        content: '新版本已就绪，是否立即重启体验？',
        showCancel: false,
        success: (res) => {
          if (res.confirm) {
            updateManager.applyUpdate();
          }
        }
      });
    });
    updateManager.onUpdateFailed(() => {
      wx.showToast({ title: '新版本下载失败，请稍后重试', icon: 'none' });
    });
  } catch (e) {
    console.warn('[UpdateManager] error:', e);
  }
}

App({
  globalData: {
    cloud: null,
    userInfo: null,
    hasReadAgreement: false,
    hasReadPrivacy: false,
    launchDataReady: null,
    cloudReady: null,
    statusBarHeight: 0,
    navBarHeight: 0,
    isLowEnd: false
  },

  onLaunch(options = {}) {
    const started = Date.now();
    this.globalData.startupAdCandidate = STARTUP_AD_SCENES.has(options.scene)
      && options.path === 'pages/activity/activity' && Object.keys(options.query || {}).length === 0;
    const metrics = this.globalData.startupMetrics = {};
    checkAppUpdate();
    metrics.updateManagerMs = Date.now() - started;
    let phaseStarted = Date.now();

    try {
      const sysInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      const menuBtn = wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : { top: 24, height: 32 };
      this.globalData.statusBarHeight = sysInfo.statusBarHeight || 20;
      this.globalData.navBarHeight = (menuBtn.top - (sysInfo.statusBarHeight || 20)) * 2 + (menuBtn.height || 32);

      const deviceInfo = wx.getDeviceInfo ? wx.getDeviceInfo() : {};
      const benchmark = deviceInfo.benchmarkLevel;
      this.globalData.isLowEnd = typeof benchmark === 'number' && benchmark >= 0 && benchmark < 20;
    } catch (e) {
      this.globalData.statusBarHeight = 20;
      this.globalData.navBarHeight = 44;
    }

    metrics.systemInfoMs = Date.now() - phaseStarted;

    wx.nextTick(() => {
      try {
        wx.getStorageInfo({
          success: (info) => {
            if (info && info.currentSize > 8 * 1024) {
              [ACTIVITY_CACHE_KEY, 'ladder_global_page1', 'ladder_page1', '__cloud_img_cache__'].forEach(k => {
                Cache.remove(k);
              });
            }
          }
        });
      } catch (e) { }
    });

    phaseStarted = Date.now();
    Privacy.init();
    metrics.privacyMs = Date.now() - phaseStarted;

    phaseStarted = Date.now();
    const { envId, resourceAppId } = config.cloud;
    if (!envId || !wx.cloud) return;

    this.globalData.cloudReady = Promise.resolve().then(async () => {
      if (resourceAppId) {
        const sharedCloud = new wx.cloud.Cloud({ resourceAppid: resourceAppId, resourceEnv: envId });
        await sharedCloud.init();
        return sharedCloud;
      }
      wx.cloud.init({ env: envId });
      return wx.cloud;
    }).then(cloud => {
      this.globalData.cloud = cloud;
      metrics.cloudReadyMs = Date.now() - started;
      return cloud;
    }).catch(err => {
      console.error('云环境初始化失败', err);
      return null;
    });
    metrics.cloudInitDispatchMs = Date.now() - phaseStarted;
    this.globalData.launchDataReady = this.globalData.cloudReady.then(ready =>
      ready ? this.fetchLaunchDataPromise() : null
    );
    metrics.onLaunchMs = Date.now() - started;
  },

  async fetchLaunchDataPromise() {
    const session = Session.version();
    const started = Date.now();
    try {
      const res = await callFn('getLaunchData');
      if (res.result.code === 0) {
        const { userInfo, activities, settings } = res.result.data;

        if (Session.commit(userInfo, session)) this.globalData.userFetchedAt = Date.now();

        if (activities) {
          Cache.set(ACTIVITY_CACHE_KEY, activities, 10);

          convertCloudUrls(activities).then(() => {
            Cache.set(ACTIVITY_CACHE_KEY, activities, 10);
          }).catch(console.warn);
        }
        if (settings) Cache.set('settings', settings, 24 * 60);

        if (!userInfo) {
          console.log("Not registered");
        }

        return res.result.data;
      }
      return null;
    } catch (e) {
      console.error("启动拉取数据异常", e);
      return null;
    } finally {
      this.globalData.startupMetrics.launchDataMs = Date.now() - started;
    }
  }
});
