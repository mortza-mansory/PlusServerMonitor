// @ts-nocheck
import { bridge } from "./bridge.js";
(function () {
    "use strict";
    var $ = function (id) { return document.getElementById(id); };
    var win = $("appWindow"), term = $("terminal");
    var lang = "fa", mode = "dark", preset = "crimson", busy = false, termVisible = false;
    var chartFilter = "server", logFilter = "all", logSeq = 0, clockSec = 21 * 3600 + 38 * 60 + 58, paused = false;
    var settings = { interval: 60, cpuThresh: 85, ramThresh: 90, diskThresh: 85 };
    function dateStr() {
        var d = new Date();
        if (lang !== "fa")
            return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
        var gy = d.getFullYear(), gm = d.getMonth() + 1, gd = d.getDate();
        var gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
        var gy2 = gm > 2 ? gy + 1 : gy;
        var days = 355666 + 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) + gd + gdm[gm - 1];
        var jy = -1595 + 33 * Math.floor(days / 12053);
        days %= 12053;
        jy += 4 * Math.floor(days / 1461);
        days %= 1461;
        if (days > 365) {
            jy += Math.floor((days - 1) / 365);
            days = (days - 1) % 365;
        }
        var jm, jd;
        if (days < 186) {
            jm = 1 + Math.floor(days / 31);
            jd = 1 + days % 31;
        }
        else {
            jm = 7 + Math.floor((days - 186) / 30);
            jd = 1 + (days - 186) % 30;
        }
        return jy + "-" + pad(jm) + "-" + pad(jd);
    }
    function osIdFromName(name) {
        var n = (name || "").toLowerCase();
        var map = [["windows server", "windows-server"], ["windows", "windows"], ["ubuntu", "ubuntu"], ["debian", "debian"], ["centos", "centos"], ["rocky", "rocky"], ["alma", "alma"], ["fedora", "fedora"], ["red hat", "rhel"], ["rhel", "rhel"], ["arch", "arch"], ["alpine", "alpine"], ["opensuse", "opensuse"], ["suse", "suse"], ["gentoo", "gentoo"], ["slackware", "slackware"], ["manjaro", "manjaro"], ["mint", "mint"], ["kali", "kali"], ["oracle", "oracle"], ["freebsd", "freebsd"]];
        for (var i = 0; i < map.length; i++)
            if (n.indexOf(map[i][0]) > -1)
                return map[i][1];
        return "linux";
    }
    function parseNum(v) { var m = String(v ?? "").replace(",", ".").match(/-?[0-9]+(\.[0-9]+)?/); return m ? parseFloat(m[0]) : 0; }
    function applyMetrics(s, M) {
        var m = s.metrics;
        m.cpu = Math.round(M.CPUPercent || 0);
        m.ram = Math.round(M.RAMPercent || 0);
        m.totalRam = M.RAMTotalGB || m.totalRam;
        m.ramUsed = M.RAMUsedGB || (m.ram * m.totalRam / 100);
        m.disk = Math.round(M.DiskPercent || 0);
        var loads = String(M.Load || "").split(/\s+/).map(parseNum);
        m.load1 = loads[0] || 0;
        m.load5 = loads[1] || m.load1;
        m.load15 = loads[2] || m.load1;
        m.down = Math.round(parseNum(M.TrafficIn));
        m.up = Math.round(parseNum(M.TrafficOut));
        m.swap = Math.round(parseNum(M.Swap));
        m.procs = Math.round(parseNum(M.Processes));
        var up = String(M.Uptime || "");
        var dm = up.match(/(\d+)\s*d/), hm = up.match(/(\d+)\s*h/);
        m.upDays = dm ? +dm[1] : 0;
        m.upHours = hm ? +hm[1] : 0;
        if (M.OS)
            s.os = osIdFromName(M.OS);
        s.history.push({ t: clockHM(), tFull: clock(), cpu: m.cpu, ram: m.ram, down: m.down, up: m.up, load: m.load1, procs: (M.TopProcesses && M.TopProcesses.length) ? M.TopProcesses : null });
        while (s.history.length > 90)
            s.history.shift();
    }
    function saveAppState() {
        try {
            bridge.saveState(JSON.stringify({ servers: savedServers, lang: lang, preset: preset, dark: mode === "dark" }));
        }
        catch (e) { }
    }
    var savedServers = [];
    var opBusy = false;
    function opStart() { if (opBusy) {
        toast(t("busyWait"));
        return false;
    } opBusy = true; setBusy(true); return true; }
    function opEnd() { opBusy = false; setBusy(false); }
    /* ===== l10n: mirrors app_fa.arb / app_en.arb, embedded in the single exe ===== */
    var L = {
        fa: { navDashboard: "داشبورد", navCharts: "نمودارها", navServices: "سرویس‌ها", navLogger: "لاگر",
            disconnect: "قطع اتصال", hdrTerminal: "ترمینال", hdrTheme: "تم", hdrAbout: "درباره", openServers: "سرورهای باز", loginAction: "ورود", loginNote: "سرور به‌صورت خودکار روی همین دستگاه ذخیره می‌شود و در منوی بالای پنجره می‌ماند؛ رمز عبور ذخیره نمی‌شود. سیستم‌عامل هم بعد از اتصال خودکار شناسایی می‌شود.", loginTitle: "ورود به سرور",
            savedServers: "سرورهای ذخیره‌شده", host: "آی‌پی / هاست", port: "پورت", username: "نام کاربری", password: "رمز عبور",
            osPreview: "سیستم‌عامل سرور (پیش‌نمایش طرح — در برنامه خودکار شناسایی می‌شود)",
            rememberServer: "این سرور را روی همین دستگاه ذخیره کن", rememberPass: "رمز را در گاوصندوق سیستم‌عامل نگه دار (Credential Manager)",
            connect: "اتصال", connecting: "در حال اتصال…", show: "نمایش", hide: "پنهان",
            checkNow: "بررسی الان", pause: "توقف موقت پایش", resume: "ادامهٔ پایش", cpu: "پردازنده", ram: "حافظه",
            cpuBarsNote: "مصرف پردازنده به‌صورت ستونی — هر ستون یک بررسی", used: "در حال استفاده", cached: "کش", free: "آزاد",
            traffic: "ترافیک شبکه", download: "دانلود", upload: "آپلود", todayTotal: "مجموع امروز", loadSystem: "بار و سیستم",
            disk: "دیسک", uptime: "آپتایم سرور", swapProcs: "Swap و پردازه‌ها", average: "میانگین", peak: "بیشینه",
            ramSameWindow: "مصرف حافظه در همان بازهٔ بررسی‌ها", trafficNote: "از شمارندهٔ کارت شبکهٔ خود سیستم — بدون Docker",
            loadAvg: "میانگین بار (Load)", loadNote: "۱ دقیقه — از /proc/loadavg یا شمارندهٔ ویندوز",
            discover: "بررسی سرویس‌ها",
            copyLogs: "کپی لاگ", refreshLog: "تازه‌سازی لاگ", searchLogs: "جستجو در لاگ…",
            setAppearance: "ظاهر و زبان", setAppearanceDesc: "زبان، تم و رنگ برنامه. همهٔ متن‌ها در فایل‌های app_fa.arb و app_en.arb هستند و داخل همان یک فایل exe جاسازی می‌شوند.",
            language: "زبان برنامه", languageDesc: "فارسی (راست‌به‌چپ) یا English (چپ‌به‌راست) — فوری عوض می‌شود",
            themeMode: "تم روشن / تیره", themeModeDesc: "از همین‌جا یا از دکمهٔ پالت در هدر", dark: "تیره", light: "روشن",
            colorPreset: "پیش‌فرض رنگی", change: "تغییر", themeTitle: "تم برنامه", themeSub: "رنگ و روشنایی کل برنامه", done: "تمام", close: "بستن",
            setSaved: "حالت ذخیره‌شده روی دستگاه", setSavedDesc: "برنامه وضعیت خودش را روی همین رایانه نگه می‌دارد تا هر بار از صفر شروع نکنی. هیچ‌چیز به بیرون فرستاده نمی‌شود.",
            setMonitoring: "پایش و هشدار", setMonitoringDesc: "فاصلهٔ بررسی و آستانه‌هایی که اگر رد شوند هشدار می‌گیری.",
            interval: "فاصلهٔ بررسی خودکار", intervalDesc: "هر بررسی فقط چند دستور خواندنی سبک است",
            cpuThreshold: "هشدار پردازنده ٪", ramThreshold: "هشدار حافظه ٪", diskThreshold: "هشدار دیسک ٪", thresholdDesc: "بالاتر از این مقدار هشدار نشان داده می‌شود",
            setData: "داده و پیکربندی", setDataDesc: "سرورهای ذخیره‌شده و تنظیمات در یک فایل روی دستگاه خودت است؛ می‌توانی از آن خروجی بگیری و روی رایانهٔ دیگر وارد کنی.",
            exportConfig: "خروجی گرفتن از پیکربندی", exportConfigDesc: "سرورها و تنظیمات، بدون رمز عبور", exportBtn: "خروجی",
            importConfig: "وارد کردن پیکربندی", importConfigDesc: "فایل خروجیِ همین برنامه را انتخاب کن", importBtn: "وارد کردن",
            clearSaved: "پاک کردن سرورهای ذخیره‌شده", clearSavedDesc: "فقط از همین دستگاه پاک می‌شوند", clearBtn: "پاک کن",
            configPath: "مسیر فایل تنظیمات",
            supportedOs: "سیستم‌عامل‌های پشتیبانی‌شده", supportedOsDesc: "بعد از اتصال، سیستم‌عامل با یک دستور خواندنی شناسایی می‌شود و آیکن خودش در منوی سرورها نشان داده می‌شود — ۲۰ توزیع لینوکس و ویندوز. آیکن‌ها داخل همان exe هستند.",
            finalSpec: "برنامهٔ نهایی دقیقاً چه می‌شود؟", finalSpecDesc: "این طرح، مشخصات نسخهٔ نهایی است:",
            connectedServers: "سرورهای متصل", lastCheck: "آخرین بررسی", nextCheckIn: "بررسی بعدی تا", seconds: "ثانیهٔ دیگر",
            notConnected: "متصل نیست", connected: "متصل", currentServer: "سرور فعلی", switchServer: "تغییر سرور", addServer: "افزودن سرور", newServer: "سرور جدید",
            aboutTitle: "دربارهٔ Plus Server Monitor", privacyBig: "ما هیچ داده‌ای جمع‌آوری نمی‌کنیم.", devBy: "توسعه‌دهنده:", resumeLink: "رزومه", githubLink: "گیت‌هاب پروژه",
            terminal: "ترمینال", theme: "تم و رنگ", about: "دربارهٔ برنامه", languageBtn: "تغییر زبان",
            allServer: "کل سرور", allLogs: "همهٔ لاگ‌ها", serverLog: "لاگ سرور", chart: "نمودار", log: "لاگ", restarts: "ری‌استارت‌ها", network: "شبکه",
            gb: "گیگابایت", days: "روز", hours: "ساعت", cores: "هسته", samples: "نمونه از لاگ بررسی‌ها", lastCheckShort: "آخرین بررسی",
            autoNext: "بررسی خودکار بعدی تا", autoEvery: "بررسی خودکار هر", second: "ثانیه", pausedNote: "پایش متوقف است — بررسی خودکار انجام نمی‌شود",
            diagTitle: "چه چیزی این مصرف را ساخت؟", diagAt: "نمونهٔ ساعت", diagNoSnapshot: "برای این نمونه، فهرست پردازه‌ها ذخیره نشده است (نمونهٔ قدیمی یا سرور جواب نداده).", diagProc: "پردازه", diagNote: "درصد CPU هر پردازه مثل top است: ۱۰۰٪ یعنی یک هستهٔ کامل. برای دیدن پردازه‌های الان، یک بررسی تازه بزن و روی آخرین نقطه کلیک کن.", diagNoData: "هنوز داده‌ای برای این نمودار نیست.", diagClickHint: "برای دیدن پردازه‌های همان لحظه کلیک کن", toastCheckDead: "چند بررسی پشت سر هم خطا داد — پایش خودکار متوقف شد. اتصال را بررسی کن.", toastConnected: "متصل شد", toastDisconnected: "اتصال قطع شد", toastServerAdded: "سرور جدید اضافه شد",
            toastServerClosed: "سرور بسته شد", toastLogRefreshed: "لاگ تازه شد", toastCopied: "لاگ کپی شد", toastExported: "پیکربندی خروجی گرفته شد",
            toastImported: "پیکربندی وارد شد", toastCleared: "سرورهای ذخیره‌شده پاک شدند", toastSaved: "ذخیره شد",
            errHost: "آی‌پی یا هاست را وارد کن.", errPort: "پورت درست نیست.", errUser: "نام کاربری را وارد کن.", errPass: "رمز عبور را وارد کن.",
            stepSsh: "اتصال SSH به", stepHostKey: "بررسی کلید میزبان و شناسایی سیستم‌عامل…", stepRead: "خواندن وضعیت سرور…",
            firstConnect: "اول به سرور وصل شو", busyWait: "عملیات در حال انجام است — صبر کن",
            svcEmpty: "هنوز چیزی بررسی نشده است.", svcAsking: "در حال پرسیدن از سرور…",
            svcHintNone: "تا وقتی بررسی نکنی، هیچ سرویسی حدس زده نمی‌شود.",
            chartHintSvc: "نمودار هر سرویس از مصرف خودش ساخته می‌شود؛ با هر بررسی، نمونهٔ تازه به لاگ اضافه می‌شود.",
            chartHintNone: "برای نمودار هر کانتینر یا سرویس، اول در صفحهٔ «سرویس‌ها» بررسی را بزن تا سرویس‌ها پیدا شوند.",
            logHintNone: "برای لاگ هر کانتینر یا سرویس، اول در صفحهٔ «سرویس‌ها» محیط اجرا را انتخاب و بررسی کن.",
            logLines: "خط لاگ — با هر بررسی و تازه‌سازی، خط‌های تازه اضافه می‌شود.",
            discoverFirst: "اول در صفحهٔ سرویس‌ها بررسی کن",
            cpuNow: "CPU الان", ramNow: "RAM الان", logSamples: "نمونه‌های لاگ", eachCheckSample: "هر بررسی یک نمونه اضافه می‌کند",
            nextIn: "بررسی بعدی تا", alertTitle: "هشدار آستانه:", alertOver: "از حد تعیین‌شده گذشته است",
            reopen: "پنجره بسته شد — باز کردن دوباره", sketchNote: "طرح اولیهٔ پنجره و ویجت‌ها — با دادهٔ نمونه",
            presetCrimson: "قرمز", presetBlue: "آبی", presetTeal: "سبزآبی", presetSky: "آبی روشن", presetViolet: "بنفش",
            tglRemember: "ذخیرهٔ سرورها", tglRememberD: "هاست، پورت و نام کاربری روی دستگاه می‌ماند؛ رمز فقط در گاوصندوق سیستم‌عامل",
            tglRestore: "بازگردانی نشست قبلی", tglRestoreD: "صفحه، سرور فعال، فیلترها و تم دقیقاً همان‌طور که بستی باز می‌شود",
            tglReconnect: "اتصال دوبارهٔ خودکار", tglReconnectD: "اگر اتصال SSH قطع شد، خودش دوباره وصل می‌شود و در ترمینال ثبت می‌کند",
            tglTray: "شروع در سینی سیستم", tglTrayD: "با ویندوز بالا می‌آید و بی‌صدا در Tray پایش می‌کند",
            tglCheckStart: "بررسی هنگام شروع", tglCheckStartD: "به‌محض باز شدن، همهٔ سرورهای ذخیره‌شده بررسی می‌شوند",
            tglNotify: "اعلان دسکتاپ", tglNotifyD: "وقتی سروری از آستانه رد شد یا قطع شد، اعلان ویندوز نشان داده می‌شود",
            spec: ["<b>یک فایل exe تنها</b> — بدون نصاب و بدون فایل اضافه؛ زبان‌ها (<code>app_fa.arb</code> و <code>app_en.arb</code>)، آیکن ۲۰ سیستم‌عامل و فونت داخل خود exe جاسازی می‌شوند (<code>go:embed</code>).",
                "<b>فقط SSH، هیچ‌چیز روی سرور نصب نمی‌شود</b> — لینوکس و ویندوز سرور؛ فقط دستورهای خواندنی سبک، با فاصلهٔ قابل تنظیم تا سرور هیچ فشاری حس نکند.",
                "<b>وضعیت روی دستگاه کاربر ذخیره می‌شود</b> — سرورها، نشست قبلی، تم، زبان، فاصلهٔ بررسی و آستانه‌ها در <code>PlusServerMonitor-data</code> کنار خود برنامه؛ رمز عبور هرگز ذخیره نمی‌شود.",
                "<b>شناسایی خودکار سیستم‌عامل</b> — <code>/etc/os-release</code> در لینوکس و PowerShell در ویندوز؛ آیکن همان سیستم در منوی سرورها و داشبورد.",
                "<b>پایش کامل از خود سیستم</b> — پردازنده، حافظه، ترافیک شبکه، Load، دیسک، آپتایم و Swap بدون نیاز به Docker؛ سرویس‌های Docker/Podman/Kubernetes جدا و به انتخاب کاربر.",
                "<b>هشدار و اعلان</b> — آستانهٔ CPU/RAM/دیسک، اعلان دسکتاپ، اتصال دوبارهٔ خودکار و شروع در Tray.",
                "<b>بدون جمع‌آوری داده</b> — نه آمار، نه ردیابی، نه حساب و نه سرور واسطه؛ خروجی/ورود پیکربندی فقط با فایل و دست خود کاربر.",
                "<b>فقط پایش</b> — برنامه هیچ اقدام تغییردهنده‌ای روی سرور انجام نمی‌دهد؛ تنها خواندن وضعیت و لاگ."],
            privacy: ["نه آمار استفاده، نه ردیابی، نه حساب کاربری و نه هیچ سرور واسطه‌ای.",
                "اتصال مستقیم از رایانهٔ تو به سرور خودت است، فقط با SSH — روی سرور چیزی نصب نمی‌شود؛ لینوکس و ویندوز سرور هر دو.",
                "رمز عبور فقط برای همان اتصال SSH استفاده می‌شود؛ اگر ذخیره شود، فقط در گاوصندوق سیستم‌عامل خودت است.",
                "سرورهای ذخیره‌شده، لاگ و نمودارها فقط روی همین دستگاه می‌مانند.",
                "برنامه فقط پایش می‌کند؛ هیچ اقدامی روی سرور انجام نمی‌دهد و تنها وضعیت و لاگ می‌خواند."] },
        en: { navDashboard: "Dashboard", navCharts: "Charts", navServices: "Services", navLogger: "Logger",
            disconnect: "Disconnect", hdrTerminal: "Terminal", hdrTheme: "Theme", hdrAbout: "About", openServers: "Open servers", loginAction: "Log in", loginNote: "The server is saved on this device automatically and stays in the menu at the top; the password is never saved. The OS is detected automatically after connecting.", loginTitle: "Connect to server",
            savedServers: "Saved servers", host: "IP / Host", port: "Port", username: "Username", password: "Password",
            osPreview: "Server OS (sketch preview — detected automatically in the app)",
            rememberServer: "Save this server on this device", rememberPass: "Keep password in the OS credential vault (Credential Manager)",
            connect: "Connect", connecting: "Connecting…", show: "Show", hide: "Hide",
            checkNow: "Check now", pause: "Pause monitoring", resume: "Resume monitoring", cpu: "Processor", ram: "Memory",
            cpuBarsNote: "CPU as columns — one bar per check", used: "Used", cached: "Cached", free: "Free",
            traffic: "Network traffic", download: "Download", upload: "Upload", todayTotal: "Today total", loadSystem: "Load & system",
            disk: "Disk", uptime: "Server uptime", swapProcs: "Swap & processes", average: "Average", peak: "Peak",
            ramSameWindow: "Memory usage over the same check window", trafficNote: "From the system's own NIC counters — no Docker needed",
            loadAvg: "Load average", loadNote: "1 minute — from /proc/loadavg or Windows counters",
            discover: "Check services",
            copyLogs: "Copy logs", refreshLog: "Refresh logs", searchLogs: "Search logs…",
            setAppearance: "Appearance & language", setAppearanceDesc: "App language, theme and color. All text lives in app_fa.arb and app_en.arb, embedded inside the single exe.",
            language: "App language", languageDesc: "فارسی (RTL) or English (LTR) — switches instantly",
            themeMode: "Light / dark theme", themeModeDesc: "Here, or from the palette button in the header", dark: "Dark", light: "Light",
            colorPreset: "Color preset", change: "Change", themeTitle: "App theme", themeSub: "Color and brightness of the whole app", done: "Done", close: "Close",
            setSaved: "State saved on this device", setSavedDesc: "The app keeps its own state on this computer so you never start from zero. Nothing is sent anywhere.",
            setMonitoring: "Monitoring & alerts", setMonitoringDesc: "Check interval and the thresholds that raise an alert.",
            interval: "Auto-check interval", intervalDesc: "Each check is only a few light read-only commands",
            cpuThreshold: "CPU alert %", ramThreshold: "RAM alert %", diskThreshold: "Disk alert %", thresholdDesc: "Alert when usage goes above this",
            setData: "Data & configuration", setDataDesc: "Saved servers and settings live in one file on your device; export it and import it on another computer.",
            exportConfig: "Export configuration", exportConfigDesc: "Servers and settings, without passwords", exportBtn: "Export",
            importConfig: "Import configuration", importConfigDesc: "Pick a file exported by this app", importBtn: "Import",
            clearSaved: "Clear saved servers", clearSavedDesc: "Removed from this device only", clearBtn: "Clear",
            configPath: "Settings file path",
            supportedOs: "Supported operating systems", supportedOsDesc: "After connecting, the OS is detected with one read-only command and its own icon shows in the server menu — 20 Linux distros and Windows. Icons live inside the same exe.",
            finalSpec: "What exactly is the final app?", finalSpecDesc: "This sketch is the spec of the final version:",
            connectedServers: "Connected servers", lastCheck: "Last check", nextCheckIn: "Next check in", seconds: "seconds",
            notConnected: "Not connected", connected: "Connected", currentServer: "Current server", switchServer: "Switch server", addServer: "Add server", newServer: "New server",
            aboutTitle: "About Plus Server Monitor", privacyBig: "We collect no data at all.", devBy: "Developer:", resumeLink: "Resume", githubLink: "Project on GitHub",
            terminal: "Terminal", theme: "Theme & color", about: "About", languageBtn: "Change language",
            allServer: "Whole server", allLogs: "All logs", serverLog: "Server log", chart: "Chart", log: "Log", restarts: "Restarts", network: "Network",
            gb: "GB", days: "days", hours: "hours", cores: "cores", samples: "samples from the check log", lastCheckShort: "last check",
            autoNext: "Next auto-check in", autoEvery: "Auto-check every", second: "seconds", pausedNote: "Monitoring paused — no auto-checks",
            diagTitle: "What used this?", diagAt: "Sample at", diagNoSnapshot: "No process snapshot was stored for this sample (old sample, or the server did not answer).", diagProc: "Process", diagNote: "Process CPU % is like top: 100% = one full core. For current processes, run a fresh check and click the latest point.", diagNoData: "No data for this chart yet.", diagClickHint: "Click to see the processes at that moment", toastCheckDead: "Several checks failed in a row — auto-monitoring paused. Check the connection.", toastConnected: "Connected", toastDisconnected: "Disconnected", toastServerAdded: "New server added",
            toastServerClosed: "Server closed", toastLogRefreshed: "Logs refreshed", toastCopied: "Logs copied", toastExported: "Configuration exported",
            toastImported: "Configuration imported", toastCleared: "Saved servers cleared", toastSaved: "Saved",
            errHost: "Enter the IP or host.", errPort: "Port is not valid.", errUser: "Enter the username.", errPass: "Enter the password.",
            stepSsh: "SSH connection to", stepHostKey: "Verifying host key and detecting OS…", stepRead: "Reading server status…",
            firstConnect: "Connect to a server first", busyWait: "An operation is running — wait",
            svcEmpty: "Nothing checked yet.", svcAsking: "Asking the server…",
            svcHintNone: "No service is guessed until you check.",
            chartHintSvc: "Each service chart is built from its own usage; every check adds a fresh sample.",
            chartHintNone: "For per-container charts, first run the check on the Services page.",
            logHintNone: "For per-service logs, first pick the runtime and check on the Services page.",
            logLines: "log lines — fresh lines arrive with every check and refresh.",
            discoverFirst: "Check on the Services page first",
            cpuNow: "CPU now", ramNow: "RAM now", logSamples: "Log samples", eachCheckSample: "Each check adds one sample",
            nextIn: "Next check in", alertTitle: "Threshold alert:", alertOver: "is over its limit",
            reopen: "Window closed — reopen", sketchNote: "Window & widget sketch — with sample data",
            presetCrimson: "Crimson", presetBlue: "Blue", presetTeal: "Teal", presetSky: "Light blue", presetViolet: "Violet",
            tglRemember: "Save servers", tglRememberD: "Host, port and username stay on the device; passwords only in the OS vault",
            tglRestore: "Restore last session", tglRestoreD: "Page, active server, filters and theme reopen exactly as you left them",
            tglReconnect: "Auto-reconnect", tglReconnectD: "If SSH drops, it reconnects by itself and logs it in the terminal",
            tglTray: "Start in system tray", tglTrayD: "Starts with Windows and monitors quietly from the tray",
            tglCheckStart: "Check on startup", tglCheckStartD: "All saved servers are checked as soon as the app opens",
            tglNotify: "Desktop notifications", tglNotifyD: "Windows notification when a server crosses a threshold or disconnects",
            spec: ["<b>One single exe</b> — no installer, no side files; languages (<code>app_fa.arb</code>, <code>app_en.arb</code>), the 20 OS icons and the font are embedded in the exe itself (<code>go:embed</code>).",
                "<b>SSH only, nothing installed on the server</b> — Linux and Windows Server; light read-only commands at an adjustable interval so the server feels nothing.",
                "<b>State saved on the user's device</b> — servers, last session, theme, language, interval and thresholds in <code>PlusServerMonitor-data</code> folder beside the app itself; passwords are never stored.",
                "<b>Automatic OS detection</b> — <code>/etc/os-release</code> on Linux, PowerShell on Windows; that OS's own icon in the server menu and dashboard.",
                "<b>Full monitoring from the system itself</b> — CPU, memory, network traffic, load, disk, uptime and swap without Docker; Docker/Podman/Kubernetes services separately, user's choice.",
                "<b>Alerts & notifications</b> — CPU/RAM/disk thresholds, desktop notifications, auto-reconnect and tray start.",
                "<b>No data collection</b> — no analytics, tracking, account or intermediary server; config export/import only by file, by the user's hand.",
                "<b>Monitoring only</b> — the app never changes anything on the server; it only reads status and logs."],
            privacy: ["No usage analytics, no tracking, no account, no intermediary server.",
                "Direct connection from your computer to your own server, SSH only — nothing installed on the server; Linux and Windows Server alike.",
                "The password is used only for that SSH connection; if saved, only in your own OS credential vault.",
                "Saved servers, logs and charts stay only on this device.",
                "The app only monitors; it takes no action on the server and only reads status and logs."] }
    };
    function t(k) { return (L[lang] && L[lang][k]) || L.en[k] || k; }
    function num(n) { var s = String(n); return lang === "fa" ? s.replace(/\d/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹"[d]; }) : s; }
    function num1(n) { var s = Number(n).toFixed(1); return lang === "fa" ? num(s).replace(".", "٫") : s; }
    function num2(n) { var s = Number(n).toFixed(2); return lang === "fa" ? num(s).replace(".", "٫") : s; }
    function pct(n) { return num(Math.round(n)) + (lang === "fa" ? "٪" : "%"); }
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    function clock() { var d = new Date(); return pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds()); }
    function clockHM() { var d = new Date(); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
    function jitter(v, amt, lo, hi) { return clamp(v + (Math.random() - 0.5) * amt, lo, hi); }
    function avg(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : 0; }
    function toast(msg) { var el = $("toast"); el.textContent = msg; el.classList.add("show"); setTimeout(function () { el.classList.remove("show"); }, 2400); }
    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
    /* ===== 20 OS icons: simplified original glyphs, embedded in the exe ===== */
    var OS = [
        { id: "ubuntu", name: "Ubuntu", c: "#e95420", g: "circle-dots" }, { id: "debian", name: "Debian", c: "#d70a53", g: "swirl" },
        { id: "centos", name: "CentOS", c: "#932279", g: "petals" }, { id: "rhel", name: "RHEL", c: "#ee0000", g: "hat" },
        { id: "rocky", name: "Rocky Linux", c: "#10b981", g: "mountain" }, { id: "alma", name: "AlmaLinux", c: "#0ea5e9", g: "infinity" },
        { id: "fedora", name: "Fedora", c: "#51a2da", g: "f" }, { id: "arch", name: "Arch Linux", c: "#1793d1", g: "arch" },
        { id: "alpine", name: "Alpine", c: "#0d597f", g: "peaks" }, { id: "opensuse", name: "openSUSE", c: "#73ba25", g: "gecko" },
        { id: "sles", name: "SUSE Linux", c: "#0c322c", g: "leaf" }, { id: "oracle", name: "Oracle Linux", c: "#c74634", g: "ring" },
        { id: "amazon", name: "Amazon Linux", c: "#ff9900", g: "smile" }, { id: "kali", name: "Kali Linux", c: "#557c94", g: "dragon" },
        { id: "mint", name: "Linux Mint", c: "#87cf3e", g: "mint" }, { id: "manjaro", name: "Manjaro", c: "#35bf5c", g: "bars" },
        { id: "gentoo", name: "Gentoo", c: "#54487a", g: "g" }, { id: "freebsd", name: "FreeBSD", c: "#ab2b28", g: "horns" },
        { id: "windows-server", name: "Windows Server", c: "#00adef", g: "windows" }, { id: "windows", name: "Windows", c: "#0078d4", g: "windows" }
    ];
    function osById(id) { for (var i = 0; i < OS.length; i++)
        if (OS[i].id === id)
            return OS[i]; return OS[0]; }
    function isWindows(id) { return id === "windows" || id === "windows-server"; }
    function osIcon(id, size) {
        size = size || 22;
        var o = osById(id), c = o.c, inner = "";
        switch (o.g) {
            case "windows":
                inner = '<path d="M3 5.5 10.5 4.4v6.1H3Z" fill="' + c + '"/><path d="M12 4.2 21 3v7.5h-9Z" fill="' + c + '" opacity=".75"/><path d="M3 12h7.5v6.1L3 17Z" fill="' + c + '" opacity=".6"/><path d="M12 12h9v7.5l-9-1.2Z" fill="' + c + '" opacity=".9"/>';
                break;
            case "circle-dots":
                inner = '<circle cx="12" cy="12" r="8.6" fill="none" stroke="' + c + '" stroke-width="2.6"/><circle cx="12" cy="3.6" r="2.3" fill="' + c + '"/><circle cx="19.4" cy="16.4" r="2.3" fill="' + c + '"/><circle cx="4.6" cy="16.4" r="2.3" fill="' + c + '"/>';
                break;
            case "swirl":
                inner = '<path d="M17.5 6.5a7.5 7.5 0 1 0 2 5.5c.4-3-1.5-5-4-5-2.2 0-3.8 1.7-3.8 3.8 0 1.8 1.3 3 3 3 1.3 0 2.2-.9 2.2-2" fill="none" stroke="' + c + '" stroke-width="2.6" stroke-linecap="round"/>';
                break;
            case "petals":
                inner = '<path d="M12 3l2.6 6.4L12 12 9.4 9.4Z" fill="' + c + '"/><path d="M21 12l-6.4 2.6L12 12l2.6-2.6Z" fill="' + c + '" opacity=".7"/><path d="M12 21l-2.6-6.4L12 12l2.6 2.6Z" fill="' + c + '" opacity=".85"/><path d="M3 12l6.4-2.6L12 12l-2.6 2.6Z" fill="' + c + '" opacity=".55"/>';
                break;
            case "hat":
                inner = '<path d="M4 15c3-5.5 7-8 10-8 3.4 0 6 2.4 6 5.4 0 1.8-1.4 2.6-3.4 2.6H9.5c-2 0-3.2.6-3.6 1.7-.3.9-1.9.4-1.9-1.7Z" fill="' + c + '"/><path d="M4 18.5h16" stroke="' + c + '" stroke-width="2.4" stroke-linecap="round"/>';
                break;
            case "mountain":
                inner = '<path d="M3 19 10 7l4 6 2.5-3.5L21 19Z" fill="' + c + '"/><circle cx="17.5" cy="5.5" r="2" fill="' + c + '" opacity=".65"/>';
                break;
            case "infinity":
                inner = '<path d="M7 8.5c2.8 0 7.2 7 10 7 2 0 3.5-1.6 3.5-3.5S19 8.5 17 8.5c-2.8 0-7.2 7-10 7-2 0-3.5-1.6-3.5-3.5S5 8.5 7 8.5Z" fill="none" stroke="' + c + '" stroke-width="2.5"/>';
                break;
            case "f":
                inner = '<circle cx="12" cy="12" r="9.2" fill="' + c + '"/><path d="M15.5 7.5c-2.6-.6-4.8 1-4.8 3.6v8.4h3v-6h3.4l.5-2.8h-3.9V9.6c0-.8.5-1.2 1.4-1.1Z" fill="#fff"/>';
                break;
            case "arch":
                inner = '<path d="M12 3 21 20h-4.4L12 9.6 7.4 20H3Z" fill="' + c + '"/><path d="M9.8 15.5h4.4l1 2.2H8.8Z" fill="' + c + '" opacity=".6"/>';
                break;
            case "peaks":
                inner = '<path d="M2.5 19 9 7l3.5 5L15 8l6.5 11Z" fill="none" stroke="' + c + '" stroke-width="2.6" stroke-linejoin="round"/>';
                break;
            case "gecko":
                inner = '<circle cx="12" cy="12" r="8.8" fill="none" stroke="' + c + '" stroke-width="2.6"/><circle cx="15.8" cy="8.2" r="2.6" fill="' + c + '"/><path d="M7 16.5c2.5-1 5-3.5 6-6.5" stroke="' + c + '" stroke-width="2.4" fill="none" stroke-linecap="round"/>';
                break;
            case "leaf":
                inner = '<path d="M19 4C10 4.5 5 9 5 17c0 1 .2 2 .5 3C6.5 14 11 9 17 6.5 12 10 8.5 14.5 7 20h2.5C17 19.5 20 13 19 4Z" fill="' + c + '"/>';
                break;
            case "ring":
                inner = '<ellipse cx="12" cy="12" rx="0" ry="6.4" fill="none" stroke="' + c + '" stroke-width="3"/>';
                break;
            case "smile":
                inner = '<path d="M4 9.5c5 3.4 11 3.4 16 0" fill="none" stroke="' + c + '" stroke-width="2.8" stroke-linecap="round"/><path d="M17.5 6.5 20.5 9l-3.6 1.2Z" fill="' + c + '"/><path d="M6 15.5c4 2.4 8 2.4 12 0" fill="none" stroke="#8b93a5" stroke-width="2.2" stroke-linecap="round"/>';
                break;
            case "dragon":
                inner = '<path d="M5 19c6 1 12-3 13-10l-3 1.5C13.5 6 10 4.5 6.5 5.5 9 7 10.5 9 10.8 11.5 8.5 11 6.5 12 5.5 14.5c1.8.2 3 .8 4 2-1.8.8-3.4 1.6-4.5 2.5Z" fill="' + c + '"/>';
                break;
            case "mint":
                inner = '<rect x="3.5" y="3.5" width="17" height="17" rx="0" fill="none" stroke="' + c + '" stroke-width="2.6"/><path d="M8 17V8.5c0-.8 1-1.2 1.6-.6L12 10l2.4-2.1c.6-.6 1.6-.2 1.6.6V17h-3v-5.6l-1 1-1-1V17Z" fill="' + c + '"/>';
                break;
            case "bars":
                inner = '<rect x="4" y="4" width="4.4" height="16" fill="' + c + '"/><rect x="10.8" y="4" width="4.4" height="10.5" fill="' + c + '"/><rect x="10.8" y="16.8" width="4.4" height="3.2" fill="' + c + '"/><path d="M17.6 4H20v16h-2.4Z" fill="' + c + '" opacity=".65"/>';
                break;
            case "g":
                inner = '<path d="M16.5 5.5c-1.2-1-2.8-1.5-4.5-1.5-4.7 0-8 3.4-8 8s3.3 8 8 8c2.9 0 5.2-1.3 6.5-3.4L12 12h7.5c.3.8.5 1.7.5 2.6" fill="none" stroke="' + c + '" stroke-width="2.7" stroke-linecap="round"/>';
                break;
            case "horns":
                inner = '<circle cx="12" cy="13.5" r="6.8" fill="' + c + '"/><path d="M6.5 8C5 5.5 5.2 3.5 6.5 2.5c.3 2 1.2 3.4 2.8 4.3M17.5 8C19 5.5 18.8 3.5 17.5 2.5c-.3 2-1.2 3.4-2.8 4.3" fill="none" stroke="' + c + '" stroke-width="2.2" stroke-linecap="round"/><circle cx="9.6" cy="12.6" r="1.1" fill="#fff"/><circle cx="14.4" cy="12.6" r="1.1" fill="#fff"/>';
                break;
            default: inner = '<circle cx="12" cy="12" r="8.5" fill="' + c + '"/>';
        }
        return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" role="img" aria-label="' + esc(o.name) + '">' + inner + '</svg>';
    }
    function genericIcon(size) { size = size || 22; return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="#8b93a5" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="7" rx="0"/><rect x="3" y="13" width="18" height="7" rx="0"/><path d="M7 7.5h.01M7 16.5h.01"/></svg>'; }
    var PRESETS = [{ id: "crimson", c: "#e5484d", key: "presetCrimson" }, { id: "blue", c: "#3b82f6", key: "presetBlue" },
        { id: "teal", c: "#14b8a6", key: "presetTeal" }, { id: "sky", c: "#38bdf8", key: "presetSky" }, { id: "violet", c: "#8b5cf6", key: "presetViolet" }];
    function accentColor() { for (var i = 0; i < PRESETS.length; i++)
        if (PRESETS[i].id === preset)
            return PRESETS[i].c; return "#e5484d"; }
    /* ===== server layers ===== */
    var presetsData = [
        { cpu: 18, ram: 62, load: 0.42, disk: 48, diskGb: 96, totalDisk: 200, upDays: 12, upHours: 4, cores: 8, totalRam: 15, down: 42, up: 18, swap: 12, procs: 214, os: "ubuntu" },
        { cpu: 34, ram: 45, load: 0.81, disk: 71, diskGb: 142, totalDisk: 200, upDays: 38, upHours: 7, cores: 4, totalRam: 8, down: 12, up: 6, swap: 4, procs: 168, os: "debian" },
        { cpu: 9, ram: 28, load: 0.22, disk: 33, diskGb: 330, totalDisk: 1000, upDays: 3, upHours: 19, cores: 16, totalRam: 32, down: 88, up: 54, swap: 0, procs: 342, os: "windows-server" }
    ];
    var servers = [], activeId = null, nextId = 1;
    function newServer(osId) {
        return { id: nextId++, host: "", port: 22, user: "", pass: "",
            os: osId || "linux", connected: false, page: "dashboard", runtime: "docker",
            discovered: {}, logs: [], history: [], serviceHistory: {}, serviceLogs: {},
            lastCheck: "", countdown: settings.interval, alerts: [], gen: 0, failCount: 0,
            metrics: { cpu: 0, ram: 0, load1: 0, load5: 0, load15: 0,
                disk: 0, diskGb: 0, totalDisk: 0, upDays: 0, upHours: 0,
                cores: 4, totalRam: 0, down: 0, up: 0, swap: 0, procs: 0, todayGb: 0 } };
    }
    function active() { for (var i = 0; i < servers.length; i++)
        if (servers[i].id === activeId)
            return servers[i]; return servers[0]; }
    function checkCmd(s) {
        return isWindows(s.os)
            ? 'powershell -Command "Get-CimInstance Win32_OperatingSystem; Get-Counter \\"\\Processor(_Total)\\% Processor Time\\",\\"\\Network Interface(*)\\Bytes Total/sec\\""'
            : "uptime; free -m; df -h /; cat /proc/net/dev; cat /proc/loadavg";
    }
    function detectCmd(s) {
        return isWindows(s.os)
            ? 'powershell -Command "(Get-CimInstance Win32_OperatingSystem).Caption"'
            : "cat /etc/os-release | grep -E '^(NAME|VERSION_ID)='";
    }
    /* ===== terminal ===== */
    function log(s, cls, text) {
        s.logs.push({ cls: cls, text: text, time: clock(), seq: ++logSeq });
        while (s.logs.length > 90)
            s.logs.shift();
        if (s.id === activeId)
            renderTerminal();
    }
    function renderTerminal() {
        var s = active();
        term.innerHTML = "";
        s.logs.forEach(function (e) {
            var line = document.createElement("div");
            var ts = document.createElement("span");
            ts.className = "ts";
            ts.textContent = "[" + dateStr() + " " + e.time + "] ";
            var msg = document.createElement("span");
            msg.className = e.cls;
            msg.textContent = e.text;
            line.appendChild(ts);
            line.appendChild(msg);
            term.appendChild(line);
        });
        term.classList.toggle("hidden", !(s.connected && termVisible));
        $("terminalBtn").classList.toggle("active", s.connected && termVisible);
        term.scrollTop = term.scrollHeight;
    }
    function setBusy(on) {
        busy = on;
        var s = active();
        ["connectBtn", "checkBtn", "discoverBtn", "disconnectBtn", "serverMenuBtn", "refreshLogBtn", "pauseBtn"].forEach(function (id) { $(id).disabled = on || (id !== "connectBtn" && id !== "serverMenuBtn" && !s.connected); });
        document.querySelectorAll(".runtime,.svc .ops .btn,.server-item-main,.server-item-close,.server-add").forEach(function (b) { b.disabled = on; });
    }
    /* ===== server dropdown: OS icon, never a green dot ===== */
    var menuOpen = false;
    function closeMenu() { menuOpen = false; $("serverMenu").hidden = true; $("serverMenuBtn").setAttribute("aria-expanded", "false"); }
    function renderServerMenu() {
        var s = active();
        $("serverMenuIcon").innerHTML = s.connected ? osIcon(s.os, 24) : genericIcon(24);
        $("serverMenuName").textContent = s.host || t("newServer");
        $("serverMenuSub").textContent = s.connected ? osById(s.os).name : t("notConnected");
        var menu = $("serverMenu");
        menu.innerHTML = "";
        var head = document.createElement("div");
        head.className = "server-menu-head";
        head.textContent = t("openServers");
        menu.appendChild(head);
        servers.forEach(function (srv) {
            var row = document.createElement("div");
            row.className = "server-item" + (srv.id === activeId ? " active" : "");
            var main = document.createElement("button");
            main.type = "button";
            main.className = "server-item-main";
            main.disabled = busy;
            main.innerHTML = '<span class="os-ico">' + (srv.connected ? osIcon(srv.os, 26) : genericIcon(26)) + '</span>' +
                '<span style="min-width:0"><span class="lname">' + esc(srv.host || t("newServer")) + '</span><br>' +
                '<span class="osname">' + esc(srv.connected ? osById(srv.os).name : t("notConnected")) + '</span></span>' +
                '<span class="sstat">' + esc(srv.id === activeId ? t("currentServer") : (srv.connected ? t("connected") : t("notConnected"))) + '</span>';
            main.addEventListener("click", function () {
                if (busy || opBusy) {
                    toast(t("busyWait"));
                    return;
                }
                closeMenu();
                if (srv.id === activeId)
                    return;
                activeId = srv.id;
                chartFilter = "server";
                logFilter = "all";
                renderAll();
            });
            row.appendChild(main);
            if (servers.length > 1) {
                var close = document.createElement("button");
                close.type = "button";
                close.className = "server-item-close";
                close.textContent = "✕";
                close.disabled = busy;
                close.setAttribute("aria-label", "Close " + srv.host);
                close.addEventListener("click", function () {
                    if (busy)
                        return;
                    servers = servers.filter(function (x) { return x.id !== srv.id; });
                    if (activeId === srv.id)
                        activeId = servers[0].id;
                    chartFilter = "server";
                    logFilter = "all";
                    closeMenu();
                    renderAll();
                    toast(t("toastServerClosed"));
                });
                row.appendChild(close);
            }
            menu.appendChild(row);
        });
        if (savedServers.length) {
            var sep1 = document.createElement("div");
            sep1.className = "server-menu-sep";
            menu.appendChild(sep1);
            var shead = document.createElement("div");
            shead.className = "server-menu-head";
            shead.textContent = t("savedServers");
            menu.appendChild(shead);
            savedServers.forEach(function (sv, idx) {
                var row = document.createElement("div");
                row.className = "server-item";
                var main = document.createElement("button");
                main.type = "button";
                main.className = "server-item-main";
                main.disabled = busy;
                var open = null;
                servers.forEach(function (x) { if (x.host === sv.host && x.user === sv.user)
                    open = x; });
                main.innerHTML = '<span class="os-ico">' + osIcon(sv.os, 26) + '</span>' +
                    '<span style="min-width:0"><span class="lname">' + esc(sv.host) + '</span><br>' +
                    '<span class="osname"><span class="ltr">' + esc(sv.user + "@" + sv.host) + '</span> · ' + esc(osById(sv.os).name) + '</span></span>' +
                    '<span class="sstat">' + esc(open ? (open.id === activeId ? t("currentServer") : t("connected")) : t("loginAction")) + '</span>';
                main.addEventListener("click", function () {
                    if (busy)
                        return;
                    closeMenu();
                    if (open) {
                        activeId = open.id;
                    }
                    else {
                        var target = active().connected ? newServer(sv.os) : active();
                        if (active().connected) {
                            servers.push(target);
                            activeId = target.id;
                        }
                        target.host = sv.host;
                        target.port = sv.port;
                        target.user = sv.user;
                        target.os = sv.os;
                        target.pass = "";
                    }
                    chartFilter = "server";
                    logFilter = "all";
                    renderAll();
                    if (!active().connected)
                        $("passInput").focus();
                });
                row.appendChild(main);
                var del = document.createElement("button");
                del.type = "button";
                del.className = "server-item-close";
                del.textContent = "✕";
                del.disabled = busy;
                del.setAttribute("aria-label", "Delete " + sv.host);
                del.addEventListener("click", function () {
                    if (busy)
                        return;
                    savedServers.splice(idx, 1);
                    renderServerMenu();
                    markSaved();
                });
                row.appendChild(del);
                menu.appendChild(row);
            });
        }
        var sep = document.createElement("div");
        sep.className = "server-menu-sep";
        menu.appendChild(sep);
        var add = document.createElement("button");
        add.type = "button";
        add.className = "server-add";
        add.disabled = busy;
        add.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg> ' + esc(t("addServer"));
        add.addEventListener("click", function () {
            if (busy)
                return;
            var srv = newServer();
            servers.push(srv);
            activeId = srv.id;
            chartFilter = "server";
            logFilter = "all";
            closeMenu();
            renderAll();
            $("hostInput").focus();
            toast(t("toastServerAdded"));
        });
        menu.appendChild(add);
    }
    $("serverMenuBtn").addEventListener("click", function (ev) {
        ev.stopPropagation();
        if (busy)
            return;
        menuOpen = !menuOpen;
        $("serverMenu").hidden = !menuOpen;
        this.setAttribute("aria-expanded", String(menuOpen));
    });
    document.addEventListener("click", function (ev) { if (menuOpen && !$("serverMenuWrap").contains(ev.target))
        closeMenu(); });
    document.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape") {
            closeMenu();
            $("themeModal").hidden = true;
            $("aboutModal").hidden = true;
            $("diagModal").hidden = true;
        }
    });
    /* ===== views ===== */
    function showView(name) {
        var s = active();
        if (s.connected && name !== "login")
            s.page = name;
        ["login", "dashboard", "charts", "services", "logger"].forEach(function (v) {
            $("view-" + v).classList.toggle("active", v === name);
        });
        document.querySelectorAll(".nav-btn").forEach(function (b) { b.classList.toggle("active", b.dataset.page === name); });
        if (name === "charts")
            renderCharts();
        if (name === "logger")
            renderLogger();
        if (name === "dashboard")
            paintDashboard();
    }
    document.querySelectorAll(".nav-btn").forEach(function (btn) {
        btn.addEventListener("click", function () { if (active().connected)
            showView(btn.dataset.page); });
    });
    $("gotoChartsBtn").addEventListener("click", function () { chartFilter = "server"; showView("charts"); });
    /* ===== chart drawings: CPU = columns, RAM = area, traffic = dual line, load = line ===== */
    var gradId = 0;
    function frame(W, H, L, R, T, B, max, times, fmt) {
        var iw = W - L - R, ih = H - T - B, g = "";
        [0, 25, 50, 75, 100].forEach(function (p) {
            var gy = T + ih * (1 - p / 100);
            g += '<line x1="' + L + '" y1="' + gy + '" x2="' + (W - R) + '" y2="' + gy + '" stroke="#fff" stroke-opacity="' + (p === 0 ? 0.22 : 0.09) + '"/>' +
                '<text x="' + (L - 7) + '" y="' + (gy + 4) + '" text-anchor="end" font-size="11" fill="#9aa0ad">' + fmt(max * p / 100) + '</text>';
        });
        if (times && times.length) {
            g += '<text x="' + L + '" y="' + (H - 6) + '" font-size="11" fill="#9aa0ad">' + num(times[0]) + '</text>' +
                '<text x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end" font-size="11" fill="#9aa0ad">' + num(times[times.length - 1]) + '</text>';
        }
        return g;
    }
    function barsSVG(values, max, color, times, big) {
        var W = 640, H = big ? 215 : 175, L = 46, R = 14, T = 12, B = 24, iw = W - L - R, ih = H - T - B, n = values.length;
        var bw = iw / Math.max(n, 36), bars = "";
        values.forEach(function (v, i) {
            var h = ih * clamp(v, 0, max) / max, x = L + iw - (n - i) * bw;
            var hot = v >= settings.cpuThresh;
            bars += '<rect x="' + (x + 1.2).toFixed(1) + '" y="' + (T + ih - h).toFixed(1) + '" width="' + Math.max(2, bw - 2.4).toFixed(1) +
                '" height="' + h.toFixed(1) + '" rx="0" fill="' + (hot ? "#e8a33d" : color) + '" fill-opacity="' + (i === n - 1 ? 1 : 0.72) + '"/>';
        });
        return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img">' + frame(W, H, L, R, T, B, max, times, function (v) { return pct(v); }) + bars + '</svg>';
    }
    function areaSVG(values, max, color, times, unit, big) {
        var W = 640, H = big ? 215 : 175, L = 46, R = 14, T = 12, B = 24, iw = W - L - R, ih = H - T - B, n = values.length, gid = "g" + (++gradId);
        function x(i) { return L + (n <= 1 ? iw : iw * i / (n - 1)); }
        function y(v) { return T + ih * (1 - clamp(v, 0, max) / max); }
        var line = values.map(function (v, i) { return x(i).toFixed(1) + "," + y(v).toFixed(1); }).join(" ");
        var area = n ? "M" + x(0) + "," + (T + ih) + values.map(function (v, i) { return " L" + x(i).toFixed(1) + "," + y(v).toFixed(1); }).join("") + " L" + x(n - 1) + "," + (T + ih) + " Z" : "";
        var fmt = function (v) { if (unit === "MB" && v >= 1024)
            return num1(v / 1024) + "G"; return unit === "%" ? pct(v) : num(Math.round(v)); };
        return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img"><defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0" stop-color="' + color + '" stop-opacity="0.42"/><stop offset="1" stop-color="' + color + '" stop-opacity="0.03"/></linearGradient></defs>' +
            frame(W, H, L, R, T, B, max, times, fmt) + '<path d="' + area + '" fill="url(#' + gid + ')"/>' +
            '<polyline points="' + line + '" fill="none" stroke="' + color + '" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>' +
            (n ? '<circle cx="' + x(n - 1) + '" cy="' + y(values[n - 1]) + '" r="9" fill="' + color + '" fill-opacity="0.22"/><circle cx="' + x(n - 1) + '" cy="' + y(values[n - 1]) + '" r="4" fill="' + color + '"/>' : "") + '</svg>';
    }
    function dualSVG(a, b, max, ca, cb, times, big) {
        var W = 640, H = big ? 215 : 175, L = 46, R = 14, T = 12, B = 24, iw = W - L - R, ih = H - T - B, n = a.length;
        function x(i) { return L + (n <= 1 ? iw : iw * i / (n - 1)); }
        function y(v) { return T + ih * (1 - clamp(v, 0, max) / max); }
        function pts(arr) { return arr.map(function (v, i) { return x(i).toFixed(1) + "," + y(v).toFixed(1); }).join(" "); }
        function areaPath(arr) { return n ? "M" + x(0) + "," + (T + ih) + arr.map(function (v, i) { return " L" + x(i).toFixed(1) + "," + y(v).toFixed(1); }).join("") + " L" + x(n - 1) + "," + (T + ih) + " Z" : ""; }
        return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img">' + frame(W, H, L, R, T, B, max, times, function (v) { return num(Math.round(v)); }) +
            '<path d="' + areaPath(a) + '" fill="' + ca + '" fill-opacity="0.14"/><path d="' + areaPath(b) + '" fill="' + cb + '" fill-opacity="0.14"/>' +
            '<polyline points="' + pts(a) + '" fill="none" stroke="' + ca + '" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>' +
            '<polyline points="' + pts(b) + '" fill="none" stroke="' + cb + '" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/></svg>';
    }
    function seedHistory(s) { }
    function seedServiceHistory(s, runtime, item) {
        var last = s.history[s.history.length - 1];
        s.serviceHistory[runtime + ":" + item.name] = [{ t: clockHM(), tFull: clock(), cpu: item.cpu, ramMb: item.ramMb, procs: last ? last.procs : null }];
    }
    function fmtRamMb(mb) { return mb >= 1024 ? num1(mb / 1024) + " GB" : num(Math.round(mb)) + " MB"; }
    /* ===== interactive charts: hover tooltip, click to diagnose ===== */
    function chartGeom(kind, n, big) {
        var W = 640, H = big ? 215 : 175, L = 46, R = 14, T = 12, B = 24;
        return { W: W, H: H, L: L, R: R, T: T, B: B, iw: W - L - R, ih: H - T - B };
    }
    function attachChart(id, cfg) {
        var box = $(id);
        if (!box)
            return;
        var old = box.querySelectorAll(".chart-crosshair,.chart-marker,.chart-tip");
        old.forEach(function (e) { e.remove(); });
        var n = cfg.times.length;
        if (!n) {
            box.style.cursor = "default";
            box.onmousemove = null;
            box.onmouseleave = null;
            box.onclick = function () { toast(t("diagNoData")); };
            return;
        }
        box.style.cursor = "pointer";
        box.title = t("diagClickHint");
        var cross = document.createElement("div");
        cross.className = "chart-crosshair";
        var marker = document.createElement("div");
        marker.className = "chart-marker";
        var tip = document.createElement("div");
        tip.className = "chart-tip";
        box.appendChild(cross);
        box.appendChild(marker);
        box.appendChild(tip);
        var g = chartGeom(cfg.kind, n, cfg.big);
        function indexAt(ev) {
            var r = box.getBoundingClientRect();
            var x = (ev.clientX - r.left) / r.width * g.W;
            if (cfg.kind === "bars") {
                var bw = g.iw / Math.max(n, 36);
                var i = n - 1 - Math.floor((g.L + g.iw - x) / bw);
                return clamp(i, 0, n - 1);
            }
            if (n <= 1)
                return 0;
            return clamp(Math.round((x - g.L) / g.iw * (n - 1)), 0, n - 1);
        }
        function pointXY(i) {
            var v = cfg.series[0].values[i];
            var x;
            if (cfg.kind === "bars") {
                var bw = g.iw / Math.max(n, 36);
                x = g.L + g.iw - (n - i) * bw + bw / 2;
            }
            else
                x = g.L + (n <= 1 ? g.iw : g.iw * i / (n - 1));
            var y = g.T + g.ih * (1 - clamp(v, 0, cfg.max) / cfg.max);
            return { x: x / g.W * 100, y: y / g.H * 100 };
        }
        function show(ev) {
            var i = indexAt(ev), pt = pointXY(i);
            cross.style.display = "block";
            cross.style.left = pt.x + "%";
            marker.style.display = "block";
            marker.style.left = pt.x + "%";
            marker.style.top = pt.y + "%";
            var rows = cfg.series.map(function (sr) {
                return '<div>' + esc(sr.label) + ': <b>' + esc(sr.fmt(sr.values[i])) + '</b></div>';
            }).join("");
            tip.innerHTML = '<div class="tip-time">' + esc(num(cfg.times[i])) + '</div>' + rows;
            tip.style.display = "block";
            var bw2 = box.clientWidth, tw = tip.offsetWidth;
            var left = pt.x / 100 * bw2 + 14;
            if (left + tw > bw2 - 4)
                left = pt.x / 100 * bw2 - tw - 14;
            tip.style.left = Math.max(4, left) + "px";
            tip.style.top = Math.max(4, pt.y / 100 * box.clientHeight - 10) + "px";
            return i;
        }
        box.onmousemove = show;
        box.onmouseleave = function () { cross.style.display = "none"; marker.style.display = "none"; tip.style.display = "none"; };
        box.onclick = function (ev) { var i = show(ev); openDiagnose(cfg, i); };
    }
    function openDiagnose(cfg, i) {
        var sample = cfg.samples[i] || {};
        $("diagTitle").textContent = t("diagTitle");
        $("diagSub").textContent = t("diagAt") + " " + num(sample.tFull || cfg.times[i] || "");
        var procs = sample.procs;
        if (!procs || !procs.length) {
            $("diagBody").innerHTML = '<div class="diag-empty">' + esc(t("diagNoSnapshot")) + '</div>';
        }
        else {
            var rows = procs.slice().sort(function (a, b) { return b.CPU - a.CPU; }).map(function (pr) {
                return '<tr><td class="num">' + num(pr.PID) + '</td><td class="pname">' + esc(pr.Name) + '</td>' +
                    '<td class="num"><b>' + pct(pr.CPU) + '</b></td><td class="num">' + pct(pr.Mem) + '</td></tr>';
            }).join("");
            $("diagBody").innerHTML = '<table class="diag-table"><thead><tr><th class="num">PID</th><th>' + esc(t("diagProc")) +
                '</th><th class="num">CPU</th><th class="num">RAM</th></tr></thead><tbody>' + rows + '</tbody></table>' +
                '<div class="diag-note">' + esc(t("diagNote")) + '</div>';
        }
        $("diagModal").hidden = false;
        $("diagCloseBtn").focus();
    }
    $("diagCloseBtn").addEventListener("click", function () { $("diagModal").hidden = true; });
    $("diagModal").addEventListener("click", function (ev) { if (ev.target === this)
        this.hidden = true; });
    window.addEventListener("resize", function () {
        document.querySelectorAll(".chart-tip,.chart-crosshair,.chart-marker").forEach(function (e) { e.style.display = "none"; });
    });
    window.addEventListener("beforeunload", function () { try {
        bridge.disconnect();
    }
    catch (e) { } });
    /* ===== dashboard ===== */
    function paintDashboard() {
        var s = active(), m = s.metrics;
        $("dashOsIcon").innerHTML = s.connected ? osIcon(s.os, 26) : genericIcon(26);
        $("dashOsName").textContent = s.connected ? osById(s.os).name : "";
        $("cpuVal").textContent = num(m.cpu);
        $("cpuHint").textContent = t("loadAvg") + " " + num2(m.load1) + " · " + num(m.cores) + " " + t("cores");
        $("ramVal").textContent = num(m.ram);
        $("ramHint").textContent = num1(m.ramUsed || 0) + " / " + num1(m.totalRam) + " " + t("gb");
        var cached = clamp(Math.round((100 - m.ram) * 0.45), 4, 30), free = Math.max(0, 100 - m.ram - cached);
        $("memUsed").style.width = m.ram + "%";
        $("memCached").style.width = cached + "%";
        $("memFree").style.width = free + "%";
        $("memUsedVal").textContent = pct(m.ram);
        $("memCachedVal").textContent = pct(cached);
        $("memFreeVal").textContent = pct(free);
        $("netHint").textContent = isWindows(s.os) ? "Ethernet · Get-Counter" : "eth0 · /proc/net/dev";
        $("netVal").textContent = num(m.down) + "↓ " + num(m.up) + "↑";
        $("netDownVal").textContent = num(m.down) + " Mb/s";
        $("netUpVal").textContent = num(m.up) + " Mb/s";
        $("netTotalVal").textContent = num(m.todayGb) + " " + t("gb");
        $("loadVal").textContent = num2(m.load1);
        var rows = [[lang === "fa" ? "۱ دقیقه" : "1 min", m.load1], [lang === "fa" ? "۵ دقیقه" : "5 min", m.load5], [lang === "fa" ? "۱۵ دقیقه" : "15 min", m.load15]];
        $("loadRows").innerHTML = rows.map(function (r) {
            var p = clamp(r[1] / m.cores * 100, 2, 100);
            return '<div class="load-row"><span>' + esc(r[0]) + '</span><span class="bar"><i class="' + (p > 85 ? "bad" : p > 65 ? "warn" : "acc") + '" style="width:' + p + '%"></i></span><b>' + num2(r[1]) + '</b></div>';
        }).join("");
        $("diskLine").textContent = pct(m.disk) + " · " + num(m.diskGb) + " / " + num(m.totalDisk) + " " + t("gb") + (isWindows(s.os) ? " (C:)" : " (/)");
        $("upLine").textContent = num(m.upDays) + " " + t("days") + " " + num(m.upHours) + " " + t("hours");
        $("swapLine").textContent = pct(m.swap) + " · " + num(m.procs);
        $("pauseBtn").textContent = paused ? t("resume") : t("pause");
        if (s.connected && s.history.length) {
            var times = s.history.map(function (p) { return p.t; });
            $("cpuChart").innerHTML = barsSVG(s.history.map(function (p) { return p.cpu; }), 100, accentColor(), times, false);
            $("cpuPeakNote").innerHTML = esc(t("peak")) + ": <b>" + pct(Math.max.apply(null, s.history.map(function (p) { return p.cpu; }))) + "</b>";
            $("ramChart").innerHTML = areaSVG(s.history.map(function (p) { return p.ram; }), 100, "#5db2d6", times, "%", false);
            var netMax = Math.max(50, Math.ceil(Math.max.apply(null, s.history.map(function (p) { return Math.max(p.down, p.up); })) * 1.25 / 25) * 25);
            $("netChart").innerHTML = dualSVG(s.history.map(function (p) { return p.down; }), s.history.map(function (p) { return p.up; }), netMax, "#2dd4bf", "#f0b45a", times, false);
            attachChart("cpuChart", { kind: "bars", big: false, max: 100, times: times, samples: s.history,
                series: [{ label: "CPU", values: s.history.map(function (p) { return p.cpu; }), fmt: function (v) { return pct(v); } }] });
            attachChart("ramChart", { kind: "area", big: false, max: 100, times: times, samples: s.history,
                series: [{ label: "RAM", values: s.history.map(function (p) { return p.ram; }), fmt: function (v) { return pct(v); } }] });
            attachChart("netChart", { kind: "dual", big: false, max: netMax, times: times, samples: s.history,
                series: [{ label: t("download"), values: s.history.map(function (p) { return p.down; }), fmt: function (v) { return num(v) + " Mb/s"; } },
                    { label: t("upload"), values: s.history.map(function (p) { return p.up; }), fmt: function (v) { return num(v) + " Mb/s"; } }] });
        }
        renderAlerts(s);
    }
    function computeAlerts(s) {
        var m = s.metrics, a = [];
        if (m.cpu >= settings.cpuThresh)
            a.push("CPU " + pct(m.cpu));
        if (m.ram >= settings.ramThresh)
            a.push("RAM " + pct(m.ram));
        if (m.disk >= settings.diskThresh)
            a.push(t("disk") + " " + pct(m.disk));
        return a;
    }
    function renderAlerts(s) {
        s.alerts = s.connected ? computeAlerts(s) : [];
        var strip = $("alertStrip");
        if (s.alerts.length) {
            strip.innerHTML = "<span><b>" + esc(t("alertTitle")) + "</b> " + esc(s.alerts.join(" · ")) + " — " + esc(t("alertOver")) + "</span>";
            strip.classList.add("show");
        }
        else
            strip.classList.remove("show");
    }
    async function doCheck(s, source) {
        if (!s.connected || opBusy)
            return;
        opBusy = true;
        setBusy(true);
        var gen = s.gen;
        try {
            var res = await bridge.checkNow();
            if (gen !== s.gen || !s.connected)
                return;
            if (res.Error)
                throw new Error(res.Error);
            applyMetrics(s, res.Metrics);
            s.failCount = 0;
        }
        catch (e) {
            if (gen !== s.gen || !s.connected)
                return;
            s.failCount = (s.failCount || 0) + 1;
            log(s, "err", "ERROR " + (e && e.message || e));
            if (s.failCount >= 3 && !paused) {
                paused = true;
                toast(t("toastCheckDead"));
                log(s, "warn", "auto-check paused after 3 failures");
            }
            return;
        }
        finally {
            opBusy = false;
            setBusy(false);
        }
        var m = s.metrics;
        s.lastCheck = clock();
        s.countdown = settings.interval;
        log(s, "cmd", "$ " + checkCmd(s));
        log(s, "ok", "cpu " + m.cpu + "%  ram " + m.ram + "%  disk " + m.disk + "%  net \u2193" + m.down + " \u2191" + m.up + " Mb/s  load " + m.load1 + "  up " + m.upDays + "d " + m.upHours + "h  (" + source + ")");
        var alerts = computeAlerts(s);
        if (alerts.length)
            log(s, "warn", "ALERT " + alerts.join(" \u00b7 "));
        if (s.id === activeId) {
            paintDashboard();
            renderServices();
            renderCharts();
            renderLogger();
            renderFooter();
        }
    }
    $("checkBtn").addEventListener("click", function () {
        var s = active();
        if (busy || opBusy || !s.connected) {
            if (opBusy)
                toast(t("busyWait"));
            return;
        }
        doCheck(s, "manual");
    });
    $("pauseBtn").addEventListener("click", function () {
        paused = !paused;
        paintDashboard();
        renderFooter();
        toast(paused ? t("pause") : t("resume"));
    });
    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) {
            var s = active();
            if (s.connected)
                s.countdown = Math.min(s.countdown, 5);
        }
    });
    setInterval(function () {
        if (busy || opBusy || document.hidden)
            return;
        servers.forEach(function (s) {
            if (!s.connected || paused)
                return;
            s.countdown--;
            if (s.countdown <= 0)
                doCheck(s, "auto");
        });
        var s = active();
        if (s.connected) {
            $("countdownNum").textContent = num(s.countdown);
            $("nextCheck").textContent = paused ? t("pausedNote") : t("autoNext") + " " + num(s.countdown) + " " + t("second");
        }
    }, 1000);
    /* ===== charts page ===== */
    function renderCharts() {
        var s = active();
        if (!s.connected)
            return;
        var items = s.discovered[s.runtime] || [];
        var keys = items.map(function (it) { return s.runtime + ":" + it.name; });
        if (chartFilter !== "server" && keys.indexOf(chartFilter) === -1)
            chartFilter = "server";
        var sel = $("chartFilterSelect");
        sel.innerHTML = '<option value="server">' + esc(t("allServer")) + '</option>' + items.map(function (it) {
            return '<option value="' + esc(s.runtime + ":" + it.name) + '">' + esc(it.name) + '</option>';
        }).join("");
        sel.value = chartFilter;
        sel.onchange = function () { chartFilter = sel.value; renderCharts(); };
        var cpu, ram, times, ramMax, ramUnit, title, ramNow, ramAvg, ramPeak, isServer = chartFilter === "server";
        if (isServer) {
            cpu = s.history.map(function (p) { return p.cpu; });
            ram = s.history.map(function (p) { return p.ram; });
            times = s.history.map(function (p) { return p.t; });
            ramMax = 100;
            ramUnit = "%";
            title = t("allServer");
            ramNow = pct(s.metrics.ram);
            ramAvg = pct(avg(ram));
            ramPeak = pct(Math.max.apply(null, ram.concat([0])));
        }
        else {
            var item = items[keys.indexOf(chartFilter)], pts = s.serviceHistory[chartFilter] || [];
            cpu = pts.map(function (p) { return p.cpu; });
            ram = pts.map(function (p) { return p.ramMb; });
            times = pts.map(function (p) { return p.t; });
            ramMax = Math.max(128, Math.ceil(Math.max.apply(null, ram.concat([0])) * 1.25 / 64) * 64);
            ramUnit = "MB";
            title = item.name;
            ramNow = fmtRamMb(item.ramMb);
            ramAvg = fmtRamMb(avg(ram));
            ramPeak = fmtRamMb(Math.max.apply(null, ram.concat([0])));
        }
        $("chartCpuTitle").innerHTML = isServer ? esc(title) : '<span class="ltr">' + esc(title) + '</span>';
        $("chartRamTitle").innerHTML = isServer ? esc(title) : '<span class="ltr">' + esc(title) + '</span>';
        $("chartSub").textContent = num(cpu.length) + " " + t("samples") + " · " + t("lastCheckShort") + " " + num(s.lastCheck || "—");
        var cpuNow = cpu.length ? cpu[cpu.length - 1] : 0;
        $("chartCpuValue").textContent = num1(cpuNow);
        $("chartRamValue").innerHTML = esc(ramNow).replace(/٪|%/, "<small>%</small>");
        $("mainCpuChart").innerHTML = barsSVG(cpu, 100, accentColor(), times, true);
        $("mainRamChart").innerHTML = areaSVG(ram, ramMax, "#5db2d6", times, ramUnit, true);
        var chartSamples = isServer ? s.history : (s.serviceHistory[chartFilter] || []);
        attachChart("mainCpuChart", { kind: "bars", big: true, max: 100, times: times, samples: chartSamples,
            series: [{ label: "CPU", values: cpu, fmt: function (v) { return pct(v); } }] });
        attachChart("mainRamChart", { kind: "area", big: true, max: ramMax, times: times, samples: chartSamples,
            series: [{ label: "RAM", values: ram, fmt: function (v) { return ramUnit === "%" ? pct(v) : fmtRamMb(v); } }] });
        $("chartCpuAvg").textContent = pct(avg(cpu));
        $("chartCpuPeak").textContent = pct(Math.max.apply(null, cpu.concat([0])));
        $("chartRamAvg").textContent = ramAvg;
        $("chartRamPeak").textContent = ramPeak;
        $("chartNetPanel").style.display = isServer ? "" : "none";
        $("chartLoadPanel").style.display = isServer ? "" : "none";
        if (isServer && s.history.length) {
            var down = s.history.map(function (p) { return p.down; }), up = s.history.map(function (p) { return p.up; });
            var netMax = Math.max(50, Math.ceil(Math.max.apply(null, down.concat(up)) * 1.25 / 25) * 25);
            $("mainNetChart").innerHTML = dualSVG(down, up, netMax, "#2dd4bf", "#f0b45a", times, true);
            $("chartNetValue").textContent = num(s.metrics.down) + "↓ " + num(s.metrics.up) + "↑";
            var loads = s.history.map(function (p) { return p.load; });
            var loadMax = Math.max(1, Math.ceil(Math.max.apply(null, loads) * 1.3 * 2) / 2);
            $("mainLoadChart").innerHTML = areaSVG(loads, loadMax, accentColor(), times, "", true);
            $("chartLoadValue").textContent = num2(s.metrics.load1);
            $("chartLoadAvg").textContent = num2(avg(loads));
            $("chartLoadPeak").textContent = num2(Math.max.apply(null, loads.concat([0])));
            attachChart("mainNetChart", { kind: "dual", big: true, max: netMax, times: times, samples: s.history,
                series: [{ label: t("download"), values: down, fmt: function (v) { return num(v) + " Mb/s"; } },
                    { label: t("upload"), values: up, fmt: function (v) { return num(v) + " Mb/s"; } }] });
            attachChart("mainLoadChart", { kind: "area", big: true, max: loadMax, times: times, samples: s.history,
                series: [{ label: t("loadAvg"), values: loads, fmt: function (v) { return num2(v); } }] });
        }
        $("chartStats").innerHTML =
            '<div class="card"><div class="label">' + esc(t("cpuNow")) + '</div><div class="value">' + pct(cpuNow) + '</div><div class="sub">' + esc(t("average")) + ' ' + pct(avg(cpu)) + ' · ' + esc(t("peak")) + ' ' + pct(Math.max.apply(null, cpu.concat([0]))) + '</div></div>' +
                '<div class="card"><div class="label">' + esc(t("ramNow")) + '</div><div class="value">' + esc(ramNow) + '</div><div class="sub">' + esc(t("average")) + ' ' + esc(ramAvg) + ' · ' + esc(t("peak")) + ' ' + esc(ramPeak) + '</div></div>' +
                '<div class="card"><div class="label">' + esc(t("logSamples")) + '</div><div class="value">' + num(cpu.length) + '</div><div class="sub">' + esc(t("eachCheckSample")) + '</div></div>' +
                '<div class="card"><div class="label">' + esc(t("lastCheck")) + '</div><div class="value">' + num(s.lastCheck || "—") + '</div><div class="sub">' + esc(t("nextIn")) + ' ' + num(s.countdown) + ' ' + esc(t("seconds")) + '</div></div>';
    }
    /* ===== services ===== */
    var runtimes = {
        docker: { cmd: "docker ps --format '{{.Names}}|{{.Status}}|{{.Image}}'",
            statsCmd: "docker stats --no-stream --format '{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}|{{.NetIO}}'",
            logCmd: function (n) { return "docker logs --tail=100 " + n; },
            items: [{ name: "website", meta: "nginx:1.27-alpine", up: "Up 12 days", cpu: 4.2, ramMb: 180, netIn: 12.4, netOut: 38.2, restarts: 0 },
                { name: "backend", meta: "site/backend:v2.4.1", up: "Up 12 days", cpu: 17.8, ramMb: 940, netIn: 8.1, netOut: 9.6, restarts: 1 },
                { name: "postgres", meta: "postgres:16-alpine", up: "Up 12 days", cpu: 11.3, ramMb: 2100, netIn: 3.2, netOut: 4.0, restarts: 0 }] },
        podman: { cmd: "podman ps --format '{{.Names}}|{{.Status}}|{{.Image}}'",
            statsCmd: "podman stats --no-stream --format '{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}|{{.NetIO}}'",
            logCmd: function (n) { return "podman logs --tail=100 " + n; },
            items: [{ name: "api", meta: "localhost/api:latest", up: "Up 3 days", cpu: 8.6, ramMb: 520, netIn: 5.4, netOut: 6.9, restarts: 0 },
                { name: "worker", meta: "localhost/worker:latest", up: "Up 3 days", cpu: 13.9, ramMb: 760, netIn: 1.8, netOut: 2.2, restarts: 2 }] },
        kubernetes: { cmd: "kubectl get pods -A --no-headers", statsCmd: "kubectl top pods -A",
            logCmd: function (n) { return "kubectl logs --tail=100 " + n; },
            items: [{ name: "web-7d9f4c6b8-x2k4p", meta: "default · Running", up: "3/3 ready", cpu: 6.1, ramMb: 240, netIn: 9.7, netOut: 21.5, restarts: 0 },
                { name: "api-5c8b7d9f6-m7q2r", meta: "default · Running", up: "2/2 ready", cpu: 12.4, ramMb: 610, netIn: 6.3, netOut: 7.1, restarts: 1 },
                { name: "db-0", meta: "data · Running", up: "1/1 ready", cpu: 15.2, ramMb: 1800, netIn: 2.6, netOut: 3.4, restarts: 0 }] }
    };
    $("runtimeSelect").addEventListener("change", function () {
        if (busy)
            return;
        var s = active();
        s.runtime = this.value;
        chartFilter = "server";
        renderServices();
        renderCharts();
        renderLogger();
    });
    function renderServices() {
        var s = active(), items = s.discovered[s.runtime];
        $("svcEmpty").style.display = items ? "none" : "";
        $("svcEmpty").textContent = t("svcEmpty");
        $("svcList").innerHTML = (items || []).map(function (it, i) {
            return '<div class="svc"><div class="who"><span class="dot"></span>' +
                '<span style="min-width:0"><span class="name">' + esc(it.name) + '</span><br><span class="meta">' + esc(it.meta) + '</span></span></div>' +
                '<div class="metrics">' +
                '<span class="metric"><span class="mlabel">CPU</span><span class="mvalue">' + pct(it.cpu) + '</span></span>' +
                '<span class="metric"><span class="mlabel">RAM</span><span class="mvalue">' + fmtRamMb(it.ramMb) + '</span></span>' +
                '<span class="metric"><span class="mlabel">' + esc(t("network")) + ' ↓ / ↑</span><span class="mvalue ltr">' + num1(it.netIn) + ' / ' + num1(it.netOut) + ' MB/s</span></span>' +
                '<span class="metric"><span class="mlabel">' + esc(t("restarts")) + '</span><span class="mvalue">' + num(it.restarts) + '</span></span></div>' +
                '<span class="up ltr">' + esc(it.up) + '</span>' +
                '<span class="ops"><button class="btn small" type="button" data-chart="' + i + '">' + esc(t("chart")) + '</button>' +
                '<button class="btn small" type="button" data-log="' + i + '">' + esc(t("log")) + '</button></span></div>';
        }).join("");
        $("svcList").querySelectorAll("[data-chart]").forEach(function (b) {
            b.disabled = busy;
            b.addEventListener("click", function () {
                var it = s.discovered[s.runtime][+b.dataset.chart];
                chartFilter = s.runtime + ":" + it.name;
                showView("charts");
            });
        });
        $("svcList").querySelectorAll("[data-log]").forEach(function (b) {
            b.disabled = busy;
            b.addEventListener("click", function () {
                var it = s.discovered[s.runtime][+b.dataset.log];
                logFilter = s.runtime + ":" + it.name;
                log(s, "cmd", "$ " + runtimes[s.runtime].logCmd(it.name));
                showView("logger");
                setTimeout(function () { $("refreshLogBtn").click(); }, 50);
            });
        });
    }
    $("discoverBtn").addEventListener("click", async function () {
        var s = active();
        if (busy || opBusy || !s.connected) {
            if (opBusy)
                toast(t("busyWait"));
            return;
        }
        opBusy = true;
        setBusy(true);
        $("svcEmpty").style.display = "";
        $("svcEmpty").textContent = t("svcAsking");
        $("svcList").innerHTML = "";
        log(s, "cmd", "$ " + runtimes[s.runtime].cmd);
        log(s, "cmd", "$ " + runtimes[s.runtime].statsCmd);
        var rtName = s.runtime === "docker" ? "Docker" : s.runtime === "podman" ? "Podman" : "Kubernetes";
        try {
            var res = await bridge.services(rtName);
            if (res.Error)
                throw new Error(res.Error);
            s.discovered[s.runtime] = (res.Services || []).map(function (it) {
                var ramMb = Math.round(it.RAMMB || 0);
                var copy = { name: it.Name, meta: it.Status, up: it.Status,
                    cpu: Math.round(parseNum(it.CPU) * 10) / 10, ramMb: ramMb, netIn: 0, netOut: 0, restarts: 0 };
                seedServiceHistory(s, s.runtime, copy);
                return copy;
            });
            log(s, "ok", "found " + s.discovered[s.runtime].length + " services (" + s.runtime + ")");
        }
        catch (e) {
            log(s, "err", "ERROR " + (e && e.message || e));
        }
        busy = false;
        opBusy = false;
        renderServices();
        renderCharts();
        renderLogger();
        setBusy(false);
    });
    /* ===== logger ===== */
    var logTemplates = [["INFO", "request handled · 200 · {ms}ms"], ["INFO", "healthcheck passed"],
        ["INFO", "connection pool · {pool}/20 active"], ["INFO", "cache hit ratio 0.9{digit}"],
        ["INFO", "background job finished · {ms}ms"], ["WARN", "slow response · {slow}ms on /api/items"],
        ["INFO", "checkpoint written · {mb}MB"], ["WARN", "retrying upstream connection (1/3)"],
        ["INFO", "tls handshake ok · {ms}ms"], ["ERROR", "upstream timeout after 5000ms · will retry"]];
    function fillTemplate(x) {
        return x.replace("{ms}", 8 + Math.floor(Math.random() * 180))
            .replace("{slow}", 900 + Math.floor(Math.random() * 1600)).replace("{pool}", 3 + Math.floor(Math.random() * 14))
            .replace("{mb}", 12 + Math.floor(Math.random() * 240)).replace("{digit}", Math.floor(Math.random() * 10));
    }
    function appendServiceLog(s, runtime, item, level, text) {
        var key = runtime + ":" + item.name;
        if (!s.serviceLogs[key])
            s.serviceLogs[key] = [];
        s.serviceLogs[key].push({ seq: ++logSeq, time: clock(), level: level, service: item.name, runtime: runtime, text: text });
        while (s.serviceLogs[key].length > 160)
            s.serviceLogs[key].shift();
    }
    function seedServiceLogs(s, runtime, item) { }
    function discoveredServices(s) {
        var out = [];
        ["docker", "podman", "kubernetes"].forEach(function (rt) {
            (s.discovered[rt] || []).forEach(function (item) { out.push({ runtime: rt, item: item, key: rt + ":" + item.name }); });
        });
        return out;
    }
    var currentLogText = "";
    function renderLogger() {
        var s = active();
        if (!s.connected)
            return;
        var svcs = discoveredServices(s);
        var valid = logFilter === "all" || logFilter === "server" || svcs.some(function (x) { return x.key === logFilter; });
        if (!valid)
            logFilter = "all";
        var lsel = $("logFilterSelect");
        lsel.innerHTML = '<option value="all">' + esc(t("allLogs")) + '</option><option value="server">' + esc(t("serverLog")) + '</option>' +
            svcs.map(function (x) { return '<option value="' + esc(x.key) + '">' + esc(x.item.name + " · " + x.runtime) + '</option>'; }).join("");
        lsel.value = logFilter;
        lsel.onchange = function () { logFilter = lsel.value; renderLogger(); };
        var entries = [], clsLevel = { cmd: "CMD", ok: "OK", warn: "WARN", err: "ERROR", info: "INFO" };
        if (logFilter === "all" || logFilter === "server")
            s.logs.forEach(function (e) { entries.push({ seq: e.seq, time: e.time, level: clsLevel[e.cls] || "INFO", service: "server", text: e.text }); });
        svcs.forEach(function (x) {
            if (logFilter !== "all" && logFilter !== x.key)
                return;
            (s.serviceLogs[x.key] || []).forEach(function (e) { entries.push(e); });
        });
        entries.sort(function (a, b) { return a.seq - b.seq; });
        var q = ($("logSearch").value || "").trim().toLowerCase();
        if (q)
            entries = entries.filter(function (e) { return (e.service + " " + e.level + " " + e.text).toLowerCase().indexOf(q) > -1; });
        entries = entries.slice(-140);
        var title, cmd;
        if (logFilter === "all") {
            title = t("allLogs");
            cmd = "";
        }
        else if (logFilter === "server") {
            title = t("serverLog");
            cmd = checkCmd(s);
        }
        else {
            var sel = svcs.filter(function (x) { return x.key === logFilter; })[0];
            title = sel.item.name;
            cmd = "$ " + runtimes[sel.runtime].logCmd(sel.item.name);
        }
        $("logTitle").innerHTML = (logFilter === "all" || logFilter === "server") ? esc(title) : '<span class="ltr">' + esc(title) + '</span>';
        $("logCmd").textContent = cmd;
        var box = $("loggerBox");
        box.innerHTML = "";
        currentLogText = entries.map(function (e) { return "[" + dateStr() + " " + e.time + "] " + e.service + " " + e.level + " " + e.text; }).join("\n");
        if (!entries.length)
            box.innerHTML = '<div class="log-empty">no log lines yet</div>';
        entries.forEach(function (e) {
            var line = document.createElement("div");
            line.className = "log-line";
            line.innerHTML = '<span class="ts">[' + dateStr() + ' ' + esc(e.time) + '] </span><span class="svc-name">' + esc(e.service) +
                ' </span><span class="lvl lvl-' + esc(e.level) + '">' + esc(e.level) + ' </span><span>' + esc(e.text) + '</span>';
            box.appendChild(line);
        });
        box.scrollTop = box.scrollHeight;
    }
    $("logSearch").addEventListener("input", renderLogger);
    $("copyLogBtn").addEventListener("click", function () {
        if (navigator.clipboard && navigator.clipboard.writeText)
            navigator.clipboard.writeText(currentLogText);
        toast(t("toastCopied"));
    });
    $("refreshLogBtn").addEventListener("click", async function () {
        var s = active();
        if (busy || opBusy || !s.connected) {
            if (opBusy)
                toast(t("busyWait"));
            return;
        }
        var svcs = discoveredServices(s);
        var targets = (logFilter === "all" || logFilter === "server") ? svcs : svcs.filter(function (x) { return x.key === logFilter; });
        if (!targets.length) {
            toast(t("discoverFirst"));
            return;
        }
        opBusy = true;
        setBusy(true);
        for (var i = 0; i < targets.length; i++) {
            var x = targets[i];
            log(s, "cmd", "$ " + runtimes[x.runtime].logCmd(x.item.name));
            var rtName = x.runtime === "docker" ? "Docker" : x.runtime === "podman" ? "Podman" : "Kubernetes";
            var out = await bridge.serviceLogs(rtName, x.item.name);
            var key = x.runtime + ":" + x.item.name;
            s.serviceLogs[key] = String(out || "").split("\n").filter(Boolean).slice(-140).map(function (line) {
                var lvl = /error|fatal/i.test(line) ? "ERROR" : /warn/i.test(line) ? "WARN" : "INFO";
                return { seq: ++logSeq, time: clock(), level: lvl, service: x.item.name, runtime: x.runtime, text: line };
            });
        }
        busy = false;
        opBusy = false;
        renderLogger();
        setBusy(false);
        toast(t("toastLogRefreshed"));
    });
    function markSaved() { saveAppState(); }
    /* ===== theme dialog: 5 presets + light/dark ===== */
    function renderPresetRow() {
        $("presetRow").innerHTML = PRESETS.map(function (p) {
            return '<button class="preset' + (p.id === preset ? " active" : "") + '" type="button" data-preset="' + p.id +
                '" style="background:' + p.c + '" aria-label="' + esc(t(p.key)) + '"><span>' + esc(t(p.key)) + '</span></button>';
        }).join("");
        $("presetRow").querySelectorAll(".preset").forEach(function (b) {
            b.addEventListener("click", function () { preset = b.dataset.preset; applyTheme(); markSaved(); });
        });
    }
    function applyTheme() {
        win.dataset.preset = preset;
        win.classList.toggle("light", mode === "light");
        renderPresetRow();
        document.querySelectorAll("#modeSeg2 button").forEach(function (b) {
            b.classList.toggle("active", b.dataset.mode === mode);
        });
        if (active() && active().connected) {
            paintDashboard();
            renderCharts();
        }
    }
    function openTheme() { $("themeModal").hidden = false; renderPresetRow(); $("themeCloseBtn").focus(); }
    $("themeBtn").addEventListener("click", openTheme);
    $("themeCloseBtn").addEventListener("click", function () { $("themeModal").hidden = true; $("themeBtn").focus(); });
    $("themeModal").addEventListener("click", function (ev) { if (ev.target === this)
        this.hidden = true; });
    document.querySelectorAll("#modeSeg2 button").forEach(function (b) {
        b.addEventListener("click", function () { mode = b.dataset.mode; applyTheme(); markSaved(); });
    });
    function eyeIcon(open) {
        return open
            ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>'
            : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.9 4.24A9.5 9.5 0 0 1 12 4c6.5 0 10 8 10 8a13.2 13.2 0 0 1-1.67 2.68M6.61 6.61A13.5 13.5 0 0 0 2 12s3.5 8 10 8a9.7 9.7 0 0 0 5.39-1.61"/><path d="m2 2 20 20"/><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/></svg>';
    }
    /* ===== language: fa/en, RTL/LTR flip ===== */
    var langSwitching = false;
    function setLanguage(next) {
        if (langSwitching)
            return;
        langSwitching = true;
        lang = next;
        document.documentElement.lang = lang;
        document.documentElement.dir = lang === "fa" ? "rtl" : "ltr";
        $("langBtnLabel").textContent = lang === "fa" ? "EN" : "FA";
        document.querySelectorAll("[data-i18n]").forEach(function (el) { el.textContent = t(el.dataset.i18n); });
        $("terminalBtn").title = t("terminal");
        $("terminalBtn").setAttribute("aria-label", t("terminal"));
        $("langBtn").title = t("languageBtn");
        $("langBtn").setAttribute("aria-label", t("languageBtn"));
        $("themeBtn").title = t("theme");
        $("themeBtn").setAttribute("aria-label", t("theme"));
        $("aboutBtn").title = t("about");
        $("aboutBtn").setAttribute("aria-label", t("about"));
        $("serverMenuBtn").setAttribute("aria-label", t("switchServer"));
        $("showPassBtn").innerHTML = eyeIcon($("passInput").type !== "password");
        $("logSearch").placeholder = t("searchLogs");
        $("privacyList").innerHTML = t("privacy").map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("");
        renderAll();
        applyTheme();
        markSaved();
        langSwitching = false;
    }
    $("langBtn").addEventListener("click", function () { setLanguage(lang === "fa" ? "en" : "fa"); });
    /* ===== footer / form / render all ===== */
    function renderFooter() {
        var s = active();
        $("footOsIcon").innerHTML = s.connected ? osIcon(s.os, 22) : genericIcon(22);
        $("connText").textContent = s.connected ? t("connected") + " · " + osById(s.os).name + " · " + s.host : t("notConnected");
        var count = servers.filter(function (x) { return x.connected; }).length;
        $("layersWrap").hidden = count === 0;
        $("connectedCount").textContent = num(count);
        $("lastCheckWrap").hidden = !s.connected;
        $("countdownWrap").hidden = !s.connected || paused;
        $("lastCheck").textContent = num(s.lastCheck || "—");
        $("countdownNum").textContent = num(s.countdown);
        $("nextCheck").textContent = s.connected ? (paused ? t("pausedNote") : t("autoNext") + " " + num(s.countdown) + " " + t("second"))
            : t("autoEvery") + " " + num(settings.interval) + " " + t("second");
    }
    function renderForm() {
        var s = active();
        $("hostInput").value = s.host;
        $("portInput").value = s.port;
        $("userInput").value = s.user;
        $("passInput").value = s.pass;
        loginError("");
        $("loginStatus").classList.remove("show");
    }
    function renderAll() {
        var s = active();
        win.classList.toggle("connected", s.connected);
        renderServerMenu();
        renderForm();
        $("navbar").classList.toggle("show", s.connected);
        $("navHost").textContent = s.user + "@" + s.host;
        document.querySelectorAll(".runtime").forEach(function (b) {
            var on = b.dataset.runtime === s.runtime;
            b.classList.toggle("active", on);
            b.setAttribute("aria-checked", String(on));
        });
        showView(s.connected ? s.page : "login");
        paintDashboard();
        renderServices();
        renderCharts();
        renderLogger();
        renderTerminal();
        renderFooter();
        setBusy(busy);
    }
    /* ===== login / disconnect ===== */
    ["hostInput", "portInput", "userInput", "passInput"].forEach(function (id) {
        $(id).addEventListener("input", function () {
            var s = active();
            s.host = $("hostInput").value.trim();
            s.port = parseInt($("portInput").value, 10) || "";
            s.user = $("userInput").value.trim();
            s.pass = $("passInput").value;
            if (id === "hostInput")
                renderServerMenu();
        });
    });
    $("showPassBtn").addEventListener("click", function () {
        var p = $("passInput"), show = p.type === "password";
        p.type = show ? "text" : "password";
        this.innerHTML = eyeIcon(show);
        this.title = show ? t("hide") : t("show");
        p.focus();
    });
    function loginError(msg) { var e = $("loginError"); e.textContent = msg; e.classList.toggle("show", !!msg); }
    $("view-login").addEventListener("submit", async function (ev) {
        ev.preventDefault();
        if (busy || opBusy)
            return;
        var s = active();
        var host = $("hostInput").value.trim(), port = parseInt($("portInput").value, 10), user = $("userInput").value.trim(), pass = $("passInput").value;
        if (!host) {
            loginError(t("errHost"));
            $("hostInput").focus();
            return;
        }
        if (!port || port < 1 || port > 65535) {
            loginError(t("errPort"));
            $("portInput").focus();
            return;
        }
        if (!user) {
            loginError(t("errUser"));
            $("userInput").focus();
            return;
        }
        if (!pass) {
            loginError(t("errPass"));
            $("passInput").focus();
            return;
        }
        loginError("");
        s.host = host;
        s.port = port;
        s.user = user;
        opBusy = true;
        setBusy(true);
        var btn = $("connectBtn"), status = $("loginStatus");
        btn.textContent = t("connecting");
        status.classList.add("show");
        status.textContent = t("stepSsh") + " " + host + " \u2026";
        try {
            var res = await bridge.connect(host, String(port), user, pass);
            $("passInput").value = "";
            s.pass = "";
            if (res.Error)
                throw new Error(res.Error);
            s.connected = true;
            s.page = "dashboard";
            s.history = [];
            applyMetrics(s, res.Metrics);
            btn.textContent = t("connect");
            status.classList.remove("show");
            termVisible = false;
            log(s, "cmd", "$ ssh " + user + "@" + host + " -p " + port);
            log(s, "cmd", "$ " + detectCmd(s));
            log(s, "ok", "detected OS: " + osById(s.os).name + " (host key pinned)");
            var exists = savedServers.some(function (x) { return x.host === host && x.user === user; });
            if (!exists)
                savedServers.unshift({ host: host, port: port, user: user, os: s.os });
            else
                savedServers.forEach(function (x) { if (x.host === host && x.user === user) {
                    x.port = port;
                    x.os = s.os;
                } });
            s.lastCheck = clock();
            s.countdown = settings.interval;
            busy = false;
            opBusy = false;
            renderAll();
            markSaved();
            saveAppState();
            toast(t("toastConnected"));
        }
        catch (e) {
            btn.textContent = t("connect");
            status.classList.remove("show");
            loginError(String(e && e.message || e));
            busy = false;
            opBusy = false;
            setBusy(false);
        }
    });
    $("disconnectBtn").addEventListener("click", function () {
        var s = active();
        if (busy || opBusy || !s.connected) {
            if (opBusy)
                toast(t("busyWait"));
            return;
        }
        s.gen++;
        try {
            bridge.disconnect();
        }
        catch (e) { }
        s.connected = false;
        s.discovered = {};
        s.serviceHistory = {};
        s.serviceLogs = {};
        s.history = [];
        s.logs = [];
        s.pass = "";
        s.page = "dashboard";
        s.alerts = [];
        chartFilter = "server";
        logFilter = "all";
        renderAll();
        toast(t("toastDisconnected"));
    });
    /* ===== about / window chrome ===== */
    $("aboutBtn").addEventListener("click", function () { $("aboutModal").hidden = false; $("aboutCloseBtn").focus(); });
    $("aboutCloseBtn").addEventListener("click", function () { $("aboutModal").hidden = true; $("aboutBtn").focus(); });
    $("aboutModal").addEventListener("click", function (ev) { if (ev.target === this)
        this.hidden = true; });
    function openExternal(url) { bridge.openExternal(url); }
    $("resumeLink").addEventListener("click", function () { openExternal("https://mortza-mansory.github.io/"); });
    $("githubLink").addEventListener("click", function () { openExternal("https://github.com/mortza-mansory/PlusServerMonitor"); });
    $("terminalBtn").addEventListener("click", function () {
        if (!active().connected) {
            toast(t("firstConnect"));
            return;
        }
        termVisible = !termVisible;
        renderTerminal();
    });
    $("minBtn").addEventListener("click", function () { bridge.minimise(); });
    $("maxBtn").addEventListener("click", function () { bridge.toggleMaximise(); });
    $("closeBtn").addEventListener("click", function () { bridge.quit(); });
    document.addEventListener("keydown", function (ev) {
        if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "r" && active().connected) {
            ev.preventDefault();
            if (!busy)
                doCheck(active(), "manual");
        }
    });
    /* ===== init: restored session shape ===== */
    servers.push(newServer());
    activeId = servers[0].id;
    (async function () {
        try {
            var state = JSON.parse(await bridge.loadState());
            if (state.servers)
                savedServers = state.servers;
            if (state.preset)
                preset = state.preset;
            if (state.dark === false)
                mode = "light";
            setLanguage(state.lang || "fa");
        }
        catch (e) {
            setLanguage("fa");
        }
        try {
            bridge.onTerminal(function (line) {
                var s = active();
                log(s, /error/i.test(line) ? "err" : "info", line);
            });
        }
        catch (e) { }
    })();
})();
