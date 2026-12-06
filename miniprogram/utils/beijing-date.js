function beijingDate(time = Date.now()) {
    const date = new Date(new Date(time).getTime() + 8 * 60 * 60 * 1000);
    return {
        year: date.getUTCFullYear(),
        month: date.getUTCMonth() + 1,
        day: date.toISOString().slice(0, 10)
    };
}

module.exports = { beijingDate };
