Component({
    options: { virtualHost: true },
    properties: {
        size: { type: Number, value: 40 },
        active: { type: Boolean, value: true }
    },
    data: { visible: true },
    pageLifetimes: {
        show() { this.setData({ visible: true }); },
        hide() { this.setData({ visible: false }); }
    }
});
