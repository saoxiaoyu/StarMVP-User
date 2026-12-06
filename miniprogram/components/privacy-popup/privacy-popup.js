const Privacy = require('../../utils/privacy');

Component({
  options: {
    virtualHost: true
  },
  properties: {
    title: {
      type: String,
      value: '用户隐私保护提示'
    },
    desc: {
      type: String,
      value: ''
    }
  },
  data: {
    innerShow: false,
    privacyContractName: '《用户隐私保护指引》'
  },
  lifetimes: {
    attached() {
      this._bindHandler();
      this._fetchPrivacyName();
    },
    detached() {
      Privacy.detach(this._onNeedPrivacy);
    }
  },
  pageLifetimes: {
    show() {
      this._bindHandler();
      this._fetchPrivacyName();
    },
    hide() {
      Privacy.detach(this._onNeedPrivacy);
      this.setData({ innerShow: false });
    }
  },
  methods: {
    noop() {},

    _bindHandler() {
      this._onNeedPrivacy = (resolve, eventInfo) => {
        this.setData({ innerShow: true });
        this._fetchPrivacyName();
      };
      Privacy.attach(this._onNeedPrivacy);
    },

    _fetchPrivacyName() {
      if (wx.getPrivacySetting) {
        wx.getPrivacySetting({
          success: (res) => {
            if (res && res.privacyContractName) {
              this.setData({ privacyContractName: res.privacyContractName });
            }
          },
          fail: (err) => {
            console.warn('[PrivacyPopup] wx.getPrivacySetting fail:', err);
          }
        });
      }
    },

    openPrivacyContract() {
      if (wx.openPrivacyContract) {
        wx.openPrivacyContract({
          fail: () => {
            wx.navigateTo({ url: '/subpkg/privacy/privacy' });
          }
        });
      } else {
        wx.navigateTo({ url: '/subpkg/privacy/privacy' });
      }
    },

    handleAgree(e) {
      console.log('[PrivacyPopup] User agreed privacy authorization', e);
      this.setData({ innerShow: false });
      Privacy.settle(true);
      this.triggerEvent('agree');
    },

    handleDisagree() {
      console.log('[PrivacyPopup] User disagreed privacy authorization');
      this.setData({ innerShow: false });
      Privacy.settle(false);
      this.triggerEvent('disagree');
    }
  }
});
