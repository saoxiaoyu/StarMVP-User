const LEVELS = [
    { level: 1, min: 0, color: '#909090', label: 'LV1' },
    { level: 2, min: 200, color: '#5BB8F5', label: 'LV2' },
    { level: 3, min: 1500, color: '#7EC97D', label: 'LV3' },
    { level: 4, min: 4500, color: '#FFB800', label: 'LV4' },
    { level: 5, min: 10800, color: '#FF7C00', label: 'LV5' },
    { level: 6, min: 28800, color: '#FF4747', label: 'LV6' },
];

function calcLevel(stars) {
    for (let i = LEVELS.length - 1; i >= 0; i--) {
        if (stars >= LEVELS[i].min) return LEVELS[i];
    }
    return LEVELS[0];
}

function getLevelProgress(stars) {
    const cur = calcLevel(stars);
    const next = LEVELS[cur.level];
    if (!next) return 100;
    return Math.floor((stars - cur.min) / (next.min - cur.min) * 100);
}

function getNextLevelStars(stars) {
    const cur = calcLevel(stars);
    const next = LEVELS[cur.level];
    if (!next) return "MAX";
    return next.min;
}

module.exports = {
    LEVELS,
    calcLevel,
    getLevelProgress,
    getNextLevelStars
};
