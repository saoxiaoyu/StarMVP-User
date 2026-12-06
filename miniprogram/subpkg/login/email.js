const { campusEmailDomain } = require('../../config.local');

const emailDomain = campusEmailDomain.trim().toLowerCase();

function isCampusEmail(email) {
    const parts = email.split('@');
    return parts.length === 2 && Boolean(parts[0]) && Boolean(emailDomain) && parts[1] === emailDomain;
}

function parseEmail(email) {
    if (!isCampusEmail(email)) return null;
    const [studentId] = email.split('@');
    if (!/^\d+$/.test(studentId)) return null;
    const gradeDigits = studentId.substring(2, 4);
    const grade = `20${gradeDigits}`;
    return { studentId, grade };
}

module.exports = {
    emailDomain,
    isCampusEmail,
    parseEmail
};
