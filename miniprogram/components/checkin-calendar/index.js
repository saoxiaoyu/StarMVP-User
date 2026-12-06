const { beijingDate } = require('../../utils/beijing-date');

Component({
    options: {
        virtualHost: true
    },

    properties: {
        year: { type: Number, value: 0 },
        month: { type: Number, value: 0 },
        today: { type: String, value: '' },
        error: { type: Boolean, value: false },
        checkinDays: {
            type: Array,
            value: []
        },
        streak: {
            type: Number,
            value: 0
        },
        loading: {
            type: Boolean,
            value: false
        }
    },

    data: {
        weeks: [],
        monthLabel: '',
        canGoNext: false,
        canGoPrev: true,
        todayChecked: false,
        milestoneText: '',
        collapsed: false
    },

    lifetimes: {
        attached() {
            this.buildCalendar();
            this.updateMilestone();
        }
    },

    observers: {
        'year, month, today, checkinDays, streak'() {
            this.buildCalendar();
            this.updateMilestone();
        }
    },

    methods: {
        buildCalendar() {
            const { year, month, checkinDays } = this.data;
            if (!year || !month) return;

            const checkinSet = new Set(checkinDays || []);
            const today = this.data.today || beijingDate().day;

            const firstDay = new Date(year, month - 1, 1).getDay();
            const daysInMonth = new Date(year, month, 0).getDate();

            const weeks = [];
            let currentWeek = [];

            for (let i = 0; i < firstDay; i++) {
                currentWeek.push({ day: 0, isEmpty: true });
            }

            let todayChecked = false;

            for (let d = 1; d <= daysInMonth; d++) {
                const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                const isCheckin = checkinSet.has(dateStr);
                const isToday = dateStr === today;
                if (isToday && isCheckin) todayChecked = true;

                currentWeek.push({ day: d, isCheckin, isToday, isEmpty: false });

                if (currentWeek.length === 7) {
                    weeks.push(currentWeek);
                    currentWeek = [];
                }
            }

            while (currentWeek.length > 0 && currentWeek.length < 7) {
                currentWeek.push({ day: 0, isEmpty: true });
            }
            if (currentWeek.length > 0) weeks.push(currentWeek);

            const monthNames = ['一月', '二月', '三月', '四月', '五月', '六月',
                '七月', '八月', '九月', '十月', '十一月', '十二月'];
            const monthLabel = `${year}年 ${monthNames[month - 1]}`;

            const curYear = Number(today.slice(0, 4));
            const curMonth = Number(today.slice(5, 7));
            const canGoNext = year < curYear || (year === curYear && month < curMonth);

            const canGoPrev = year > 2026 || (year === 2026 && month > 2);

            this.setData({ weeks, monthLabel, canGoNext, canGoPrev, todayChecked });
        },

        updateMilestone() {
            const streak = this.data.streak || 0;
            let text = '';
            if (streak < 7) {
                text = `🔥 已连签 ${streak} 天 · 再签 ${7 - streak} 天解锁「签到日升」`;
            } else if (streak < 30) {
                text = `🔥 已连签 ${streak} 天 · 再签 ${30 - streak} 天解锁「月相守恒」`;
            } else {
                text = `🔥 已连签 ${streak} 天 · 坚持不懈，你超棒！`;
            }
            this.setData({ milestoneText: text });
        },

        toggleCollapse() {
            this.setData({ collapsed: !this.data.collapsed });
        },

        onPrevMonth() {
            if (!this.data.canGoPrev) return;
            let { year, month } = this.data;
            month--;
            if (month < 1) { month = 12; year--; }
            this.triggerEvent('monthchange', { year, month });
        },

        onNextMonth() {
            if (!this.data.canGoNext) return;
            let { year, month } = this.data;
            month++;
            if (month > 12) { month = 1; year++; }
            this.triggerEvent('monthchange', { year, month });
        }
    }
});
