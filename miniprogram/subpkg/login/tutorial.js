const { emailTutorialFileId } = require('../../config.local');
let cachedPath = '';
let cachedAt = 0;
let inFlight = null;

function downloadTutorial(cloud) {
    if (inFlight) return inFlight;
    inFlight = (async () => {
        if (cachedPath && Date.now() - cachedAt < 24 * 60 * 60 * 1000) {
            const exists = await new Promise(resolve => wx.getFileSystemManager().access({
                path: cachedPath, success: () => resolve(true), fail: () => resolve(false)
            }));
            if (exists) return cachedPath;
        }
        if (!cloud) throw new Error('云服务暂不可用');
        const result = await cloud.downloadFile({ fileID: emailTutorialFileId });
        if (!result.tempFilePath) throw new Error('教程下载失败');
        cachedPath = result.tempFilePath;
        cachedAt = Date.now();
        return cachedPath;
    })().finally(() => { inFlight = null; });
    return inFlight;
}

module.exports = { downloadTutorial };
