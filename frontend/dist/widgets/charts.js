export class ColumnChart {
    constructor(color, warnColor) {
        this.color = color;
        this.warnColor = warnColor;
        this.values = [];
        this.canvas = document.createElement("canvas");
        this.canvas.className = "chart";
    }
    get el() { return this.canvas; }
    push(v) {
        this.values.push(v);
        if (this.values.length > 60)
            this.values.shift();
        this.draw();
    }
    draw() {
        const dpr = window.devicePixelRatio || 1;
        const w = this.canvas.clientWidth || 400;
        const h = this.canvas.clientHeight || 140;
        this.canvas.width = w * dpr;
        this.canvas.height = h * dpr;
        const ctx = this.canvas.getContext("2d");
        if (!ctx)
            return;
        ctx.scale(dpr, dpr);
        ctx.strokeStyle = "rgba(140,150,170,0.25)";
        ctx.lineWidth = 1;
        for (let i = 1; i < 4; i++) {
            ctx.beginPath();
            ctx.moveTo(0, (h / 4) * i);
            ctx.lineTo(w, (h / 4) * i);
            ctx.stroke();
        }
        const n = Math.max(this.values.length, 1);
        const bw = w / 60;
        this.values.forEach((v, i) => {
            const bh = Math.min(v, 100) / 100 * (h - 8);
            ctx.fillStyle = v > 85 ? this.warnColor : this.color;
            ctx.fillRect(w - (n - i) * bw + 1, h - bh, Math.max(bw - 2, 2), bh);
        });
    }
}
export class AreaChart {
    constructor(color) {
        this.color = color;
        this.values = [];
        this.canvas = document.createElement("canvas");
        this.canvas.className = "chart";
    }
    get el() { return this.canvas; }
    push(v) {
        this.values.push(v);
        if (this.values.length > 60)
            this.values.shift();
        this.draw();
    }
    draw() {
        const dpr = window.devicePixelRatio || 1;
        const w = this.canvas.clientWidth || 400;
        const h = this.canvas.clientHeight || 140;
        this.canvas.width = w * dpr;
        this.canvas.height = h * dpr;
        const ctx = this.canvas.getContext("2d");
        if (!ctx)
            return;
        ctx.scale(dpr, dpr);
        ctx.strokeStyle = "rgba(140,150,170,0.25)";
        for (let i = 1; i < 4; i++) {
            ctx.beginPath();
            ctx.moveTo(0, (h / 4) * i);
            ctx.lineTo(w, (h / 4) * i);
            ctx.stroke();
        }
        if (this.values.length < 2)
            return;
        const step = w / 59;
        const x0 = w - (this.values.length - 1) * step;
        ctx.beginPath();
        this.values.forEach((v, i) => {
            const x = x0 + i * step;
            const y = h - Math.min(v, 100) / 100 * (h - 8);
            if (i === 0)
                ctx.moveTo(x, y);
            else
                ctx.lineTo(x, y);
        });
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.lineTo(w, h);
        ctx.lineTo(x0, h);
        ctx.closePath();
        ctx.fillStyle = this.color + "33";
        ctx.fill();
    }
}
