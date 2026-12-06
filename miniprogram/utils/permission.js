const invoke = (method, options = {}) => new Promise((resolve, reject) => {
  wx[method]({ ...options, success: resolve, fail: reject });
});

async function openAlbumSettings() {
  const answer = await invoke('showModal', {
    title: '允许保存二维码', content: '请在小程序设置中开启“保存到相册”，开启后将继续本次保存。',
    confirmText: '去设置', cancelText: '取消', confirmColor: '#07C160'
  });
  if (!answer.confirm) return false;
  const result = await invoke('openSetting');
  return !!(result.authSetting && result.authSetting['scope.writePhotosAlbum']);
}

async function checkAndAuthorizePhotoAlbum() {
  const result = await invoke('getSetting');
  const status = (result.authSetting || {})['scope.writePhotosAlbum'];
  if (status === true) return true;
  if (status === false) return openAlbumSettings();
  await invoke('authorize', { scope: 'scope.writePhotosAlbum' });
  return true;
}

function checkAndAuthorizeCamera() {
  return new Promise((resolve, reject) => {
    wx.getSetting({
      success: (settingRes) => {
        const authStatus = settingRes.authSetting['scope.camera'];

        if (authStatus === true) {
          resolve(true);
        } else if (authStatus === undefined) {
          wx.authorize({
            scope: 'scope.camera',
            success: () => {
              resolve(true);
            },
            fail: (err) => {
              console.warn('[Permission] wx.authorize scope.camera fail:', err);
              if (err && err.errMsg && err.errMsg.includes('system permission denied')) {
                _showSystemPermissionModal('相机');
              }
              reject(err);
            }
          });
        } else {
          wx.showModal({
            title: '需要相机权限',
            content: '该功能需要使用您的相机，请前往设置开启相机权限',
            confirmText: '去开启',
            cancelText: '取消',
            confirmColor: '#07C160',
            success: (modalRes) => {
              if (modalRes.confirm) {
                wx.openSetting({
                  success: (openRes) => {
                    if (openRes.authSetting['scope.camera']) {
                      resolve(true);
                    } else {
                      reject(new Error('AUTH_SETTING_NOT_ENABLED'));
                    }
                  },
                  fail: (openErr) => reject(openErr)
                });
              } else {
                reject(new Error('USER_CANCEL'));
              }
            },
            fail: (modalErr) => reject(modalErr)
          });
        }
      },
      fail: (err) => reject(err)
    });
  });
}

async function safeSaveImageToPhotosAlbum(tempFilePath, isCurrent = () => true) {
  if (!tempFilePath) throw new Error('MISSING_FILE_PATH');
  try {
    if (wx.requirePrivacyAuthorize) await invoke('requirePrivacyAuthorize');
    if (!isCurrent() || !await checkAndAuthorizePhotoAlbum() || !isCurrent()) return false;
    try {
      await invoke('saveImageToPhotosAlbum', { filePath: tempFilePath });
    } catch (err) {
      const message = (err && err.errMsg) || '';

      if (!/system permission/i.test(message) && /auth den(y|ied)/i.test(message)) {
        if (!await openAlbumSettings() || !isCurrent()) return false;
        await invoke('saveImageToPhotosAlbum', { filePath: tempFilePath });
      } else {
        throw err;
      }
    }
    if (isCurrent()) wx.showToast({ title: '已保存到相册', icon: 'success' });
    return true;
  } catch (err) {
    const message = (err && (err.errMsg || err.message)) || '';
    if (/system permission denied/i.test(message)) {
      _showSystemPermissionModal('相册/照片');
    } else if (/cancel|deny|denied|disagree|privacy.*reject|USER_CANCEL/i.test(message)) {
      return false;
    } else if (isCurrent()) {
      wx.showToast({ title: '保存失败，请重试', icon: 'none' });
    }
    return false;
  }
}

function safeScanCode(options = {}) {
  return new Promise((resolve, reject) => {
    wx.scanCode({
      onlyFromCamera: options.onlyFromCamera || false,
      scanType: options.scanType || ['qrCode'],
      ...options,
      success: (res) => {
        resolve(res);
      },
      fail: (err) => {
        console.warn('[Permission] wx.scanCode fail:', err);
        const errMsg = (err && err.errMsg) || '';

        if (errMsg === 'scanCode:fail cancel') {
          reject({ isCancel: true, errMsg });
          return;
        }

        if (errMsg.includes('auth deny') || errMsg.includes('auth denied')) {
          wx.showModal({
            title: '需要相机权限',
            content: '扫码需要使用摄像头，请前往设置开启相机权限',
            confirmText: '去设置',
            confirmColor: '#07C160',
            success: (r) => {
              if (r.confirm) wx.openSetting();
            }
          });
        } else if (errMsg.includes('system permission denied')) {
          _showSystemPermissionModal('相机');
        } else {
          wx.showToast({ title: '扫码未成功', icon: 'none' });
        }

        reject(err);
      }
    });
  });
}

function _showSystemPermissionModal(permName) {
  wx.showModal({
    title: `系统${permName}权限受限`,
    content: `微信无法访问您的手机${permName}。请前往手机系统「设置」->「微信」中，开启${permName}访问权限。`,
    showCancel: false,
    confirmText: '知道了',
    confirmColor: '#07C160'
  });
}

module.exports = {
  checkAndAuthorizePhotoAlbum,
  checkAndAuthorizeCamera,
  safeSaveImageToPhotosAlbum,
  safeScanCode
};
