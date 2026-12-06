const { getStatus } = require('../../utils/activity');

Component({
    options: {
        virtualHost: true
    },

    properties: {
        item: {
            type: Object,
            value: {}
        }
    },

    data: {
        status: 'upcoming',
        statusText: '',
        statusColor: ''
    },

    observers: {
        'item': function (val) {
            if (val && val.startDate && val.endDate) {
                const s = getStatus(val.startDate, val.endDate);
                let text = '';
                let color = '';
                if (s === 'upcoming') { text = '未开始'; color = '#5BB8F5'; }
                else if (s === 'ongoing') { text = '进行中'; color = '#07C160'; }
                else if (s === 'ended') { text = '已结束'; color = '#999999'; }
                else { text = '时间待确认'; color = '#999999'; }

                const start = val.startDate ? val.startDate.substring(5, 10).replace('-', '/') : '';
                const end = val.endDate ? val.endDate.substring(5, 10).replace('-', '/') : '';
                const dateStr = start && end ? `${start}-${end}` : start;

                this.setData({
                    status: s,
                    statusText: text,
                    statusColor: color,
                    parsedDate: dateStr
                });
            }
        }
    },

    methods: {
        onTap() {
            if (this._opening) return;
            if (this.data.item && this.data.item._id) {
                this._opening = true;
                wx.navigateTo({
                    url: `/subpkg/activity-detail/activity-detail?id=${encodeURIComponent(this.data.item._id)}`,
                    complete: () => { this._opening = false; }
                });
            }
        },

        onImgError(e) {
            this.setData({ 'item.imgUrl': '/images/zhanwei.png' });
        }
    }
});
