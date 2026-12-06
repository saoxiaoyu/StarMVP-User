const { convertWithCache } = require('./cloud-img-cache');

async function resolveBadgeImgs(badges) {
    if (!badges || badges.length === 0) return badges;
    return convertWithCache(badges, ['imgUrl']);
}

module.exports = { resolveBadgeImgs };
