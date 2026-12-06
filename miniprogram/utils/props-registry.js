const { badgeImages } = require('../config.local');

const PROPS_REGISTRY = {

    'prop_starframe': {
        id: 'prop_starframe',
        name: '星光头像框',
        description: '为头像添加流光溢彩的星光边框',
        imgUrl: '/images/zhanwei.png',
        previewUrl: '/images/zhanwei.png',
        effectType: 'avatar_frame',
        effectConfig: { frameUrl: '/images/zhanwei.png' }
    },
    'prop_goldbadge': {
        id: 'prop_goldbadge',
        name: '黄金天梯光环',
        description: '天梯页面显示专属金色光环',
        imgUrl: '/images/zhanwei.png',
        previewUrl: '/images/zhanwei.png',
        effectType: 'ladder_aura',
        effectConfig: { color: '#FFD700', size: 'large' }
    },

    'badge_pioneer': {
        id: 'badge_pioneer', type: 'badge',
        name: '开拓者', motto: '星图由你绘制，宇宙因你而生。', description: '星图由你绘制，宇宙因你而生。',
        rarity: 4, isHidden: false, unlockHint: '开发团队专属',
        source: 'system', imgUrl: badgeImages.badge_pioneer || '/images/zhanwei.png'
    },
    'badge_first_activity': {
        id: 'badge_first_activity', type: 'badge',
        name: '星际初航', motto: '每段旅程，都始于第一次点火。', description: '每段旅程，都始于第一次点火。',
        rarity: 1, isHidden: false, unlockHint: '参加第1次活动',
        source: 'system', imgUrl: badgeImages.badge_first_activity || '/images/zhanwei.png',
        progressField: 'totalActivities', targetValue: 1
    },
    'badge_active_5': {
        id: 'badge_active_5', type: 'badge',
        name: '星火常燃', motto: '五次点亮，你已是星海中最稳定的那颗。', description: '五次点亮，你已是星海中最稳定的那颗。',
        rarity: 2, isHidden: false, unlockHint: '累计参加5次活动',
        source: 'system', imgUrl: badgeImages.badge_active_5 || '/images/zhanwei.png',
        progressField: 'totalActivities', targetValue: 5
    },
    'badge_active_20': {
        id: 'badge_active_20', type: 'badge',
        name: '星云探索者', motto: '深入星云，你已看见常人看不见的光。', description: '深入星云，你已看见常人看不见的光。',
        rarity: 3, isHidden: false, unlockHint: '累计参加20次活动',
        source: 'system', imgUrl: badgeImages.badge_active_20 || '/images/zhanwei.png',
        progressField: 'totalActivities', targetValue: 20
    },
    'badge_active_100': {
        id: 'badge_active_100', type: 'badge',
        name: '超新星', motto: '你的热情，已足以照亮整片星域。', description: '你的热情，已足以照亮整片星域。',
        rarity: 4, isHidden: false, unlockHint: '累计参加100次活动',
        source: 'system', imgUrl: badgeImages.badge_active_100 || '/images/zhanwei.png',
        progressField: 'totalActivities', targetValue: 100
    },
    'badge_stars_1000': {
        id: 'badge_stars_1000', type: 'badge',
        name: '千星候', motto: '积少成多，每一颗都算数。', description: '积少成多，每一颗都算数。',
        rarity: 1, isHidden: false, unlockHint: '累计获得1000星辰',
        source: 'system', imgUrl: badgeImages.badge_stars_1000 || '/images/zhanwei.png',
        progressField: 'stars', targetValue: 1000
    },
    'badge_stars_10000': {
        id: 'badge_stars_10000', type: 'badge',
        name: '万星爵', motto: '万点星辰，汇成属于你的银河。', description: '万点星辰，汇成属于你的银河。',
        rarity: 3, isHidden: false, unlockHint: '累计获得10000星辰',
        source: 'system', imgUrl: badgeImages.badge_stars_10000 || '/images/zhanwei.png',
        progressField: 'stars', targetValue: 10000
    },
    'badge_checkin_7': {
        id: 'badge_checkin_7', type: 'badge',
        name: '签到日升', motto: '七日不缺，日日有光。', description: '七日不缺，日日有光。',
        rarity: 1, isHidden: false, unlockHint: '连续签到7天',
        source: 'system', imgUrl: badgeImages.badge_checkin_7 || '/images/zhanwei.png',
        progressField: 'consecutiveCheckins', targetValue: 7
    },
    'badge_checkin_30': {
        id: 'badge_checkin_30', type: 'badge',
        name: '月相守恒', motto: '三十日如一，这份坚持比任何星辰都耀眼。', description: '三十日如一，这份坚持比任何星辰都耀眼。',
        rarity: 3, isHidden: false, unlockHint: '连续签到30天',
        source: 'system', imgUrl: badgeImages.badge_checkin_30 || '/images/zhanwei.png',
        progressField: 'consecutiveCheckins', targetValue: 30
    },
    'badge_night_owl': {
        id: 'badge_night_owl', type: 'badge',
        name: '夜猫子', motto: '深夜的星空，只有你们看得到。', description: '深夜的星空，只有你们看得到。',
        rarity: 2, isHidden: true, unlockHint: '23:00–01:00 签到',
        source: 'system', imgUrl: badgeImages.badge_night_owl || '/images/zhanwei.png'
    }
};

module.exports = { PROPS_REGISTRY };
