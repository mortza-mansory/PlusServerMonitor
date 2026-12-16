import { bridge } from "./bridge.js";
const $ = (id) => document.getElementById(id);
const input = (id) => $(id);
const select = (id) => $(id);
const L = {
    fa: {
        loginTitle: "اتصال به سرور", host: "آی‌پی / هاست", port: "پورت",
        username: "نام کاربری", password: "رمز عبور", connect: "اتصال",
        connecting: "در حال اتصال…", disconnect: "قطع اتصال",
        loginNote: "سرور روی همین دستگاه ذخیره می‌شود؛ رمز عبور هرگز ذخیره نمی‌شود. سیستم‌عامل بعد از اتصال خودکار شناسایی می‌شود.",
        navDashboard: "داشبورد", navServices: "سرویس‌ها", navCharts: "نمودارها", navLogger: "لاگر",
        cpu: "پردازنده", ram: "حافظه", traffic: "ترافیک", load: "بار سیستم",
        disk: "دیسک", uptime: "زمان روشن بودن", processes: "پردازه‌ها", swap: "سواپ",
        runtime: "محیط اجرا", discover: "پیدا کردن سرویس‌ها",
        logFilter: "سرویس", refreshLogs: "تازه‌سازی لاگ",
        notConnected: "متصل نیست", connected: "متصل", newServer: "سرور جدید",
        firstConnect: "اول به سرور وصل شو", busy: "عملیات در حال انجام است — صبر کن",
        checkDone: "بررسی انجام شد", noServices: "سرویسی پیدا نشد",
        noData: "هنوز داده‌ای نیست", tapHint: "برای تشخیص روی ستون بزن",
        diagTitle: "چه چیزی این مصرف را ساخت؟", diagNone: "برای این نمونه فهرست پردازه‌ها ذخیره نشده است.",
        proc: "پردازه", noBackend: "نسخهٔ اندروید هنوز ساخته نشده — این پیش‌نمایش رابط کاربری است.",
    },
    en: {
        loginTitle: "Connect to server", host: "IP / Host", port: "Port",
        username: "Username", password: "Password", connect: "Connect",
        connecting: "Connecting…", disconnect: "Disconnect",
        loginNote: "The server is saved on this device; the password is never saved. The OS is detected automatically after connecting.",
        navDashboard: "Dashboard", navServices: "Services", navCharts: "Charts", navLogger: "Logger",
        cpu: "CPU", ram: "RAM", traffic: "Traffic", load: "System load",
        disk: "Disk", uptime: "Uptime", processes: "Processes", swap: "Swap",
        runtime: "Runtime", discover: "Discover services",
        logFilter: "Service", refreshLogs: "Refresh logs",
        notConnected: "Not connected", connected: "Connected", newServer: "New server",
        firstConnect: "Connect to a server first", busy: "An operation is running — wait",
        checkDone: "Check done", noServices: "No services found",
        noData: "No data yet", tapHint: "Tap a bar to diagnose",
        diagTitle: "What used this?", diagNone: "No process snapshot was stored for this sample.",
        proc: "Process", noBackend: "The Android build does not exist yet — this is a UI preview.",
    },
};
let lang = "fa";
let page = "login";
let connected = false;
let busy = false;
let savedServers = [];
let services = [];
const history = [];
let autoTimer;
let failures = 0;
const t = (key) => L[lang][key] ?? key;
const num = (v) => {
    const m = String(v ?? "").replace(",", ".").match(/-?[0-9]+(\.[0-9]+)?/);
    return m ? parseFloat(m[0]) : 0;
};
function toast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.hidden = false;
    window.setTimeout(() => (el.hidden = true), 2600);
}
function applyLanguage(next) {
    lang = next;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "fa" ? "rtl" : "ltr";
    select("langSelect").value = lang;
    document.querySelectorAll("[data-i18n]").forEach((el) => {
        el.textContent = t(el.dataset.i18n ?? "");
    });
    $("loginTitle").textContent = t("loginTitle");
    $("connectBtn").textContent = t("connect");
    $("disconnectBtn").textContent = t("disconnect");
    $("discoverBtn").textContent = t("discover");
    $("logsBtn").textContent = t("refreshLogs");
    renderServerMenu();
    renderConn();
    saveState();
}
function renderServerMenu() {
    const sel = select("serverSelect");
    sel.innerHTML = "";
    const add = (value, label) => {
        const o = document.createElement("option");
        o.value = value;
        o.textContent = label;
        sel.appendChild(o);
    };
    add("", t("newServer"));
    savedServers.forEach((s, i) => add(String(i), `${s.user}@${s.host}`));
}
function renderConn() {
    $("connDot").className = "dot" + (connected ? " on" : "");
    $("connText").textContent = connected ? t("connected") : t("notConnected");
}
function showPage(next) {
    if (next !== "login" && !connected) {
        toast(t("firstConnect"));
        next = "login";
    }
    page = next;
    ["login", "dashboard", "services", "charts", "logger"].forEach((p) => {
        $(`page-${p}`).hidden = p !== page;
    });
    document.querySelectorAll("#bottomNav [data-page]").forEach((b) => {
        b.classList.toggle("active", b.dataset.page === page);
    });
    drawCharts();
}
async function saveState() {
    try {
        await bridge.saveState(JSON.stringify({
            servers: savedServers,
            lang,
            preset: select("themeSelect").value,
            dark: document.body.dataset.mode !== "light",
        }));
    }
    catch { /* state is best-effort */ }
}
function setBusy(next) {
    busy = next;
    $("connectBtn").disabled = next;
    $("checkBtn").disabled = next;
    $("discoverBtn").disabled = next;
    $("logsBtn").disabled = next;
}
function applyMetrics(m) {
    const cpu = Math.round(m.CPUPercent ?? 0);
    const ram = Math.round(m.RAMPercent ?? 0);
    $("cpuVal").textContent = `${cpu}%`;
    $("ramVal").textContent = `${ram}%`;
    $("ramDetail").textContent =
        m.RAMTotalGB ? `${(m.RAMUsedGB ?? 0).toFixed(1)} / ${m.RAMTotalGB.toFixed(1)} GB` : "";
    const loads = String(m.Load ?? "").split(/\s+/).map(num);
    history.push({
        cpu, ram,
        down: num(m.TrafficIn), up: num(m.TrafficOut),
        load: loads[0] ?? 0,
        procs: m.TopProcesses?.length ? m.TopProcesses : null,
    });
    while (history.length > 90)
        history.shift();
    const stats = [
        [t("disk"), `${Math.round(m.DiskPercent ?? 0)}%`],
        [t("load"), String(loads[0] ?? 0)],
        [t("uptime"), String(m.Uptime ?? "—")],
        [t("processes"), String(m.Processes ?? "—")],
        [t("traffic"), `↓ ${m.TrafficIn ?? "—"}  ↑ ${m.TrafficOut ?? "—"}`],
        [t("swap"), String(m.Swap ?? "—")],
    ];
    $("statGrid").innerHTML = stats
        .map(([k, v]) => `<div class="stat"><span>${k}</span><strong>${v}</strong></div>`)
        .join("");
    drawCharts();
}
function drawBars(canvas, values, max) {
    const ctx = canvas.getContext("2d");
    if (!ctx)
        return;
    const w = (canvas.width = canvas.clientWidth * devicePixelRatio);
    const h = (canvas.height = canvas.clientHeight * devicePixelRatio);
    ctx.clearRect(0, 0, w, h);
    if (!values.length)
        return;
    const accent = getComputedStyle(document.body).getPropertyValue("--accent");
    ctx.fillStyle = accent;
    const bw = w / Math.max(values.length, 30);
    values.forEach((v, i) => {
        const bh = Math.min(1, v / max) * h;
        ctx.fillRect(i * bw + 1, h - bh, Math.max(2, bw - 2), bh);
    });
}
function drawArea(canvas, values, max) {
    const ctx = canvas.getContext("2d");
    if (!ctx)
        return;
    const w = (canvas.width = canvas.clientWidth * devicePixelRatio);
    const h = (canvas.height = canvas.clientHeight * devicePixelRatio);
    ctx.clearRect(0, 0, w, h);
    if (values.length < 2)
        return;
    const accent = getComputedStyle(document.body).getPropertyValue("--accent");
    ctx.beginPath();
    values.forEach((v, i) => {
        const x = (i / (values.length - 1)) * w;
        const y = h - Math.min(1, v / max) * h;
        if (i === 0)
            ctx.moveTo(x, y);
        else
            ctx.lineTo(x, y);
    });
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2 * devicePixelRatio;
    ctx.stroke();
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.globalAlpha = 1;
}
function drawCharts() {
    if (!connected)
        return;
    drawBars($("cpuChart"), history.map((s) => s.cpu), 100);
    drawArea($("ramChart"), history.map((s) => s.ram), 100);
    drawArea($("trafficChart"), history.map((s) => s.down), Math.max(1, ...history.map((s) => s.down)));
    drawArea($("loadChart"), history.map((s) => s.load), Math.max(1, ...history.map((s) => s.load)));
}
function diagnose(sample) {
    $("sheetTitle").textContent = t("diagTitle");
    const body = $("sheetBody");
    if (!sample?.procs?.length) {
        body.innerHTML = `<p class="hint">${t("diagNone")}</p>`;
    }
    else {
        const rows = [...sample.procs]
            .sort((a, b) => (b.CPU ?? 0) - (a.CPU ?? 0))
            .map((p) => `<tr><td>${p.Name ?? ""}</td><td dir="ltr">${(p.CPU ?? 0).toFixed(1)}%</td><td dir="ltr">${(p.Mem ?? 0).toFixed(1)}%</td></tr>`)
            .join("");
        body.innerHTML = `<table><tr><th>${t("proc")}</th><th>CPU</th><th>RAM</th></tr>${rows}</table>`;
    }
    $("sheet").hidden = false;
}
async function doCheck(manual) {
    if (!connected || busy) {
        if (busy && manual)
            toast(t("busy"));
        return;
    }
    setBusy(true);
    try {
        const res = await bridge.checkNow();
        if (res.Error)
            throw new Error(res.Error);
        failures = 0;
        applyMetrics(res.Metrics);
        if (manual)
            toast(t("checkDone"));
    }
    catch (e) {
        failures++;
        if (failures >= 3)
            stopAuto();
        if (manual)
            toast(e instanceof Error ? e.message : String(e));
    }
    finally {
        setBusy(false);
    }
}
function startAuto() {
    stopAuto();
    autoTimer = window.setInterval(() => {
        if (!document.hidden)
            void doCheck(false);
    }, 60000);
}
function stopAuto() {
    if (autoTimer)
        window.clearInterval(autoTimer);
    autoTimer = undefined;
}
async function connect(ev) {
    ev.preventDefault();
    if (busy)
        return;
    if (!bridge.available) {
        toast(t("noBackend"));
        return;
    }
    const host = input("hostInput").value.trim();
    const port = input("portInput").value.trim() || "22";
    const user = input("userInput").value.trim();
    const pass = input("passInput").value;
    setBusy(true);
    $("connectBtn").textContent = t("connecting");
    $("loginError").hidden = true;
    try {
        const res = await bridge.connect(host, port, user, pass);
        if (res.Error)
            throw new Error(res.Error);
        input("passInput").value = "";
        connected = true;
        failures = 0;
        if (!savedServers.some((s) => s.host === host && s.user === user)) {
            savedServers.push({ host, port, user });
        }
        renderServerMenu();
        renderConn();
        applyMetrics(res.Metrics);
        saveState();
        showPage("dashboard");
        startAuto();
    }
    catch (e) {
        const err = $("loginError");
        err.textContent = e instanceof Error ? e.message : String(e);
        err.hidden = false;
    }
    finally {
        setBusy(false);
        $("connectBtn").textContent = t("connect");
    }
}
async function discover() {
    if (!connected || busy)
        return;
    setBusy(true);
    try {
        const res = await bridge.services(select("runtimeSelect").value);
        if (res.Error)
            throw new Error(res.Error);
        services = res.Services ?? [];
        const list = $("serviceList");
        list.innerHTML = services.length
            ? ""
            : `<p class="empty">${t("noServices")}</p>`;
        services.forEach((s) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "service";
            b.innerHTML = `<b>${s.Name ?? ""}</b><small>${s.Status ?? ""} · CPU ${s.CPU ?? "—"} · RAM ${s.RAM ?? "—"}</small>`;
            b.addEventListener("click", () => {
                select("logSelect").value = s.Name ?? "";
                showPage("logger");
                void refreshLogs();
            });
            list.appendChild(b);
        });
        const logSel = select("logSelect");
        logSel.innerHTML = "";
        services.forEach((s) => {
            const o = document.createElement("option");
            o.value = s.Name ?? "";
            o.textContent = s.Name ?? "";
            logSel.appendChild(o);
        });
    }
    catch (e) {
        toast(e instanceof Error ? e.message : String(e));
    }
    finally {
        setBusy(false);
    }
}
async function refreshLogs() {
    if (!connected || busy)
        return;
    const name = select("logSelect").value;
    if (!name)
        return;
    setBusy(true);
    try {
        $("logView").textContent = await bridge.serviceLogs(select("runtimeSelect").value, name);
    }
    finally {
        setBusy(false);
    }
}
async function init() {
    document.body.dataset.preset = "crimson";
    document.body.dataset.mode = "dark";
    try {
        const state = JSON.parse(await bridge.loadState());
        if (Array.isArray(state.servers))
            savedServers = state.servers;
        if (state.preset) {
            document.body.dataset.preset = state.preset;
            select("themeSelect").value = state.preset;
        }
        if (state.dark === false)
            document.body.dataset.mode = "light";
        applyLanguage(state.lang === "en" ? "en" : "fa");
    }
    catch {
        applyLanguage("fa");
    }
    bridge.onTerminal((line) => {
        const view = $("logView");
        view.textContent += line + "\n";
    });
    showPage("login");
}
$("loginForm").addEventListener("submit", connect);
$("eyeBtn").addEventListener("click", () => {
    const p = input("passInput");
    p.type = p.type === "password" ? "text" : "password";
});
$("disconnectBtn").addEventListener("click", async () => {
    stopAuto();
    await bridge.disconnect();
    connected = false;
    history.length = 0;
    renderConn();
    showPage("login");
});
$("checkBtn").addEventListener("click", () => {
    if (!connected)
        toast(t("firstConnect"));
    else
        void doCheck(true);
});
$("discoverBtn").addEventListener("click", () => void discover());
$("logsBtn").addEventListener("click", () => void refreshLogs());
document.querySelectorAll("#bottomNav [data-page]").forEach((b) => {
    b.addEventListener("click", () => showPage(b.dataset.page));
});
select("serverSelect").addEventListener("change", () => {
    const i = select("serverSelect").value;
    if (i === "")
        return;
    const s = savedServers[Number(i)];
    if (!s)
        return;
    input("hostInput").value = s.host;
    input("portInput").value = s.port;
    input("userInput").value = s.user;
    showPage("login");
});
select("langSelect").addEventListener("change", () => applyLanguage(select("langSelect").value));
select("themeSelect").addEventListener("change", () => {
    document.body.dataset.preset = select("themeSelect").value;
    drawCharts();
    saveState();
});
$("modeBtn").addEventListener("click", () => {
    document.body.dataset.mode = document.body.dataset.mode === "light" ? "dark" : "light";
    saveState();
});
$("cpuChart").addEventListener("click", (ev) => {
    if (!history.length)
        return;
    const rect = ev.target.getBoundingClientRect();
    const ratio = (ev.clientX - rect.left) / rect.width;
    const idx = Math.min(history.length - 1, Math.max(0, Math.floor(ratio * Math.max(history.length, 30))));
    diagnose(history[idx]);
});
$("sheetClose").addEventListener("click", () => ($("sheet").hidden = true));
$("sheet").addEventListener("click", (ev) => {
    if (ev.target === $("sheet"))
        $("sheet").hidden = true;
});
window.addEventListener("resize", drawCharts);
document.addEventListener("visibilitychange", () => {
    if (!document.hidden && connected)
        void doCheck(false);
});
void init();
