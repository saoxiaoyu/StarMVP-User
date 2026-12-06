const ACTIVITY_CACHE_KEY = 'activities_by_start_v1_page1';
const BEIJING_OFFSET = 8 * 60 * 60 * 1000;

function getStatus(startDate, endDate, now = Date.now()) {
    const start = String(startDate || '').slice(0, 10);
    const end = String(endDate || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start > end) return 'unknown';
    const today = new Date(now + BEIJING_OFFSET).toISOString().slice(0, 10);
    if (today < start) return 'upcoming';
    if (today > end) return 'ended';
    return 'ongoing';
}

function nextDateBoundary(now = Date.now()) {
    const day = 24 * 60 * 60 * 1000;
    return day - ((now + BEIJING_OFFSET) % day) + 100;
}

module.exports = { getStatus, nextDateBoundary, ACTIVITY_CACHE_KEY };
