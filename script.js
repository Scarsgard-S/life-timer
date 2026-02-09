/**
 * CLEAN DISH | Roadmap 2026
 * Architecture: Event-Driven, Modular, Web Worker
 * Version: 2.0 (Production)
 */

const CONFIG = {
    dates: {
        start: new Date('2026-01-01T00:00:00'),
        deadline: new Date('2026-04-26T23:59:59'),
    },
    resource: {
        weekdayHours: 7,
        weekendHours: 2
    },
    storage: {
        historyKey: 'cleandish_data_v2', // New Version Key
        stateKey: 'cleandish_timer_state_v2',
        settingsKey: 'cleandish_settings_v1'
    },
    // --- 🚀 PRODUCTION SCHEMES (REAL MINUTES) ---
    schemes: {
        'deep_flow': { title: '🧘 Deep Flow (3h)', work: 80, break: 20, cycles: 2 },
        'admin_first': {
            title: '⚡ Admin First (4h)',
            timeline: [
                { type: 'work', minutes: 30, label: 'ADMIN / WARM-UP' },
                { type: 'break', minutes: 10, label: 'SHORT REST' },
                { type: 'work', minutes: 90, label: 'DEEP WORK I' },
                { type: 'break', minutes: 20, label: 'RECHARGE' },
                { type: 'work', minutes: 90, label: 'DEEP WORK II' }
            ]
        },
        'balanced_4h': { title: '⚖️ Balanced (4h)', work: 45, break: 20, cycles: 4 },
        'intense_3h': { title: '🔥 Intense (3h)', work: 50, break: 15, cycles: 3 },
        'task_2h': { title: '🎯 Task Block (2h)', work: 50, break: 20, cycles: 2 },
        'hard_mode': { title: '🏔️ Hard Mode (6h)', work: 50, break: 12, cycles: 6 },
        'long_run': { title: '🐢 Long Run (6h)', work: 40, break: 24, cycles: 6 },
        'sprint_90': { title: '🚀 Sprint (90m)', work: 40, break: 10, cycles: 2 },
        'pomodoro': { title: '🍅 Pomodoro', work: 25, break: 5, cycles: 2 },
    }
};

/* --- CORE UTILITIES --- */

class EventEmitter {
    constructor() { this.events = {}; }
    on(event, listener) { if (!this.events[event]) this.events[event] = []; this.events[event].push(listener); }
    emit(event, data) { if (this.events[event]) { this.events[event].forEach(listener => listener(data)); } }
}

class StorageService {
    static safeGet(key, defaultValue) {
        try {
            const item = localStorage.getItem(key);
            return item ? JSON.parse(item) : defaultValue;
        } catch (e) {
            console.error(`Storage Warning: Corrupt data for key "${key}". Resetting.`, e);
            return defaultValue;
        }
    }
    static safeSet(key, value) {
        try { localStorage.setItem(key, JSON.stringify(value)); }
        catch (e) { console.error('Storage Error:', e); }
    }
}

const DateUtils = {
    formatNumber: (num) => num.toLocaleString('ru-RU'),
    formatTime: (seconds) => {
        const m = Math.floor(seconds / 60).toString().padStart(2, '0');
        const s = (seconds % 60).toString().padStart(2, '0');
        return `${m}:${s}`;
    },
    getLocalDateKey: (date = new Date()) => {
        const offset = date.getTimezoneOffset() * 60000;
        return new Date(date.getTime() - offset).toISOString().split('T')[0];
    },
    calculateResource: (startDate, endDate) => {
        let totalSeconds = 0;
        let current = new Date(startDate);
        current.setHours(0, 0, 0, 0);
        const end = new Date(endDate);
        end.setHours(0, 0, 0, 0);

        while (current < end) {
            const day = current.getDay();
            const isWeekend = (day === 0 || day === 6);
            totalSeconds += (isWeekend ? CONFIG.resource.weekendHours : CONFIG.resource.weekdayHours) * 3600;
            current.setDate(current.getDate() + 1);
        }
        return totalSeconds;
    },
    getNextBeautifulTime: () => {
        const now = new Date();
        const currentH = now.getHours();
        let candidates = [];
        for (let h of [currentH, currentH + 1, currentH + 2]) {
            [0, 15, 30, 45].forEach(m => {
                const hMod = h % 24;
                candidates.push({ h: hMod, m });
            });
        }
        const validDates = candidates.map(c => {
            const d = new Date(now);
            d.setHours(c.h); d.setMinutes(c.m); d.setSeconds(0); d.setMilliseconds(0);
            if (d <= now) d.setDate(d.getDate() + 1);
            return d;
        }).filter(d => d > now).sort((a, b) => a - b);
        return validDates.length > 0 ? validDates[0] : null;
    }
};

/* --- AUDIO SYNTHESIZER --- */
class SoundManager {
    constructor() {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }

    play() {
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, this.ctx.currentTime); // A5
        osc.frequency.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.6);

        gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.6);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start();
        osc.stop(this.ctx.currentTime + 0.6);
    }
}

/* --- WEB WORKER (Inline) --- */
const createWorker = () => {
    const workerCode = `
    let timerId = null;
    let expected = null;
    let interval = 1000;
    self.onmessage = function(e) {
        const { command } = e.data;
        if (command === 'start') {
            expected = Date.now();
            if (timerId) clearTimeout(timerId);
            timerId = setTimeout(step, interval);
        } else if (command === 'stop') {
            if (timerId) clearTimeout(timerId);
            timerId = null;
        }
    };
    function step() {
        self.postMessage('tick');
        expected += interval;
        let nextDelay = Math.max(0, interval - (Date.now() - expected));
        timerId = setTimeout(step, nextDelay);
    }
    `;
    const blob = new Blob([workerCode], { type: 'application/javascript' });
    return new Worker(URL.createObjectURL(blob));
};

/* --- LOGIC LAYER --- */

class TimerEngine extends EventEmitter {
    constructor() {
        super();
        this.state = StorageService.safeGet(CONFIG.storage.stateKey, this._getDefaultState());

        // Safety check for unknown schemes (e.g. after migration)
        if (!CONFIG.schemes[this.state.schemeKey]) {
            console.warn(`Scheme '${this.state.schemeKey}' not found. Resetting to default.`);
            this.state.schemeKey = 'balanced_4h';
            this.reset();
        }

        this.worker = createWorker();
        this.worker.onmessage = (e) => { if (e.data === 'tick') this._onTick(); };

        // Resume state logic
        if (this.state.isRunning && this.state.targetEndTime) {
            const delta = Math.ceil((this.state.targetEndTime - Date.now()) / 1000);
            if (delta > 0) {
                this.state.timeLeft = delta;
                this.worker.postMessage({ command: 'start' });
            } else {
                this.state.timeLeft = 0;
                this._handleCycleComplete();
            }
        } else if (this.state.smartStartTarget) {
            this.worker.postMessage({ command: 'start' });
        }
    }

    _getDefaultState() {
        return {
            schemeKey: 'balanced_4h', mode: 'work', timeLeft: 0, cycle: 1, stepIndex: 0,
            customLabel: null, isRunning: false, autoStart: false, targetEndTime: null, smartStartTarget: null
        };
    }

    _persist() {
        StorageService.safeSet(CONFIG.storage.stateKey, this.state);
        this.emit('update', this.state);
    }

    _initTimeForMode() {
        const scheme = CONFIG.schemes[this.state.schemeKey];
        if (scheme.timeline) {
            const step = scheme.timeline[this.state.stepIndex];
            if (step) {
                this.state.mode = step.type;
                this.state.timeLeft = Math.floor(step.minutes * 60);
                this.state.customLabel = step.label;
                this.state.cycle = this.state.stepIndex + 1;
            } else { this.state.timeLeft = 0; }
        } else {
            const minutes = this.state.mode === 'work' ? scheme.work : scheme.break;
            this.state.timeLeft = Math.floor(minutes * 60);
            this.state.customLabel = null;
        }
    }

    setScheme(key) {
        if (!CONFIG.schemes[key]) return;
        this.state.schemeKey = key;
        this.state.smartStartTarget = null;
        this.reset();
    }

    toggleAutoStart(isEnabled) { this.state.autoStart = isEnabled; this._persist(); }

    activateSmartStart() {
        if (this.state.isRunning) return null;
        const target = DateUtils.getNextBeautifulTime();
        if (target) {
            this.state.smartStartTarget = target.getTime();
            this.worker.postMessage({ command: 'start' });
            this._persist();
            return target;
        }
        return null;
    }

    cancelSmartStart() {
        this.state.smartStartTarget = null;
        this.worker.postMessage({ command: 'stop' });
        this._persist();
    }

    start() {
        this.state.smartStartTarget = null;
        if (this.state.isRunning) return;
        this.state.isRunning = true;
        this.state.targetEndTime = Date.now() + (this.state.timeLeft * 1000);
        this.worker.postMessage({ command: 'start' });
        this._persist();
    }

    pause() {
        this.state.isRunning = false;
        this.state.targetEndTime = null;
        this.state.smartStartTarget = null;
        this.worker.postMessage({ command: 'stop' });
        this._persist();
    }

    reset() {
        this.pause();
        this.state.cycle = 1; this.state.stepIndex = 0; this.state.mode = 'work';
        this.state.smartStartTarget = null;
        this._initTimeForMode();
        this._persist();
    }

    _onTick() {
        const now = Date.now();
        if (this.state.smartStartTarget) {
            if (this.state.smartStartTarget - now <= 0) {
                this.state.smartStartTarget = null;
                this.emit('notify', { title: "Clean Dish", body: "Пора! Время наступило." });
                this.emit('sound');
                this.start();
            } else { this.emit('update', this.state); }
            return;
        }

        if (!this.state.isRunning || !this.state.targetEndTime) return;
        const secondsLeft = Math.ceil((this.state.targetEndTime - now) / 1000);

        if (secondsLeft !== this.state.timeLeft) {
            this.state.timeLeft = Math.max(0, secondsLeft);
            this.emit('update', this.state);
            if (this.state.timeLeft <= 0) this._handleCycleComplete();
        }
    }

    _handleCycleComplete() {
        this.worker.postMessage({ command: 'stop' });
        this.state.isRunning = false;
        this.state.targetEndTime = null;
        const scheme = CONFIG.schemes[this.state.schemeKey];
        let minutesEarned = 0;
        let sessionFinished = false;

        if (scheme.timeline) {
            const step = scheme.timeline[this.state.stepIndex];
            if (step.type === 'work') minutesEarned = step.minutes;
            this.state.stepIndex++;
            if (this.state.stepIndex >= scheme.timeline.length) {
                sessionFinished = true;
                this.state.stepIndex = 0;
            }
        } else {
            if (this.state.mode === 'work') {
                minutesEarned = scheme.work;
                if (this.state.cycle >= scheme.cycles) {
                    if (this.state.schemeKey !== 'pomodoro') {
                        sessionFinished = true;
                        this.state.cycle = 1;
                        this.state.mode = 'work';
                    } else { this.state.mode = 'break'; }
                } else { this.state.mode = 'break'; }
            } else {
                if (this.state.schemeKey === 'pomodoro' && this.state.cycle >= scheme.cycles) {
                    sessionFinished = true;
                    this.state.cycle = 1;
                    this.state.mode = 'work';
                } else {
                    this.state.mode = 'work';
                    this.state.cycle++;
                }
            }
        }

        this.emit('complete', { mode: sessionFinished ? 'done' : this.state.mode, minutesEarned, schemeKey: this.state.schemeKey });
        this.emit('sound');
        this._initTimeForMode();
        this._persist();

        const nextLabel = this.state.customLabel || (this.state.mode === 'work' ? 'FOCUS' : 'BREAK');
        if (sessionFinished) {
            this.emit('notify', { title: "Clean Dish", body: "Сессия завершена!" });
        } else if (this.state.autoStart) {
            this.emit('notify', { title: "Clean Dish", body: `Смена: ${nextLabel}` });
            this.start();
        }
    }
}

class StatsManager {
    constructor() { this.history = StorageService.safeGet(CONFIG.storage.historyKey, {}); }
    addMinutes(dateStr, minutes) {
        this.history[dateStr] = (this.history[dateStr] || 0) + parseFloat(minutes);
        this._persist();
    }
    setMinutes(dateStr, minutes) { this.history[dateStr] = parseFloat(minutes); this._persist(); }
    _persist() { StorageService.safeSet(CONFIG.storage.historyKey, this.history); }
    getHistory() { return this.history; }
    getTotalMinutes() { return Object.values(this.history).reduce((acc, val) => acc + val, 0); }
    getStreak() {
        let streak = 0;
        let d = new Date();
        const todayKey = DateUtils.getLocalDateKey(d);
        if (this.history[todayKey] > 0) streak++;
        while (true) {
            d.setDate(d.getDate() - 1);
            if (this.history[DateUtils.getLocalDateKey(d)] > 0) streak++;
            else break;
        }
        return streak;
    }
}

/* --- UI LAYER --- */

class HeatmapRenderer {
    constructor(containerId, monthsId, tooltipId) {
        this.grid = document.getElementById(containerId);
        this.months = document.getElementById(monthsId);
        this.tooltip = document.getElementById(tooltipId);
    }

    render(history, start, end) {
        const frag = document.createDocumentFragment();
        this.months.innerHTML = '';
        this.grid.innerHTML = '';
        const now = new Date();
        let curr = new Date(start);
        curr.setDate(curr.getDate() - curr.getDay());
        let wIdx = 0; let lMonth = -1;

        while (curr <= end) {
            if (curr.getDay() === 0) {
                const m = curr.getMonth();
                if (m !== lMonth) {
                    if (wIdx > 0 || m !== 11) {
                        const lbl = document.createElement('div');
                        lbl.className = 'month-label';
                        lbl.textContent = curr.toLocaleDateString('ru-RU', { month: 'short' }).replace('.', '');
                        lbl.style.left = `${wIdx * 14}px`;
                        this.months.appendChild(lbl);
                    }
                    lMonth = m;
                }
                wIdx++;
            }
            const sq = document.createElement('div');
            sq.className = 'heatmap-square';
            const k = DateUtils.getLocalDateKey(curr);
            const min = history[k] || 0;
            const h = min / 60;

            let l = 0;
            if (h >= 6) l = 5; else if (h >= 4.5) l = 4; else if (h >= 3) l = 3; else if (h >= 1.5) l = 2; else if (h > 0) l = 1;
            sq.dataset.level = l;

            if (curr.toDateString() === now.toDateString()) {
                sq.classList.add('is-today');
                setTimeout(() => sq.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }), 500);
            }
            const tooltipText = `<b>${curr.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', weekday: 'short' })}</b><br>${h.toFixed(2)} ч.`;
            sq.addEventListener('mouseenter', (e) => this._showTooltip(e, tooltipText));
            sq.addEventListener('mouseleave', () => this._hideTooltip());
            frag.appendChild(sq);
            curr.setDate(curr.getDate() + 1);
        }
        this.grid.appendChild(frag);
    }
    _showTooltip(e, html) {
        const rect = e.target.getBoundingClientRect();
        this.tooltip.innerHTML = html;
        this.tooltip.style.display = 'block';
        this.tooltip.style.left = (rect.left + window.scrollX - 20) + 'px';
        this.tooltip.style.top = (rect.top + window.scrollY - 40) + 'px';
    }
    _hideTooltip() { this.tooltip.style.display = 'none'; }
}

class UIManager {
    constructor(timerEngine, statsManager) {
        this.timer = timerEngine;
        this.stats = statsManager;
        this.sound = new SoundManager();
        this.heatmap = new HeatmapRenderer('heatmap-grid', 'heatmap-months', 'custom-tooltip');
        this.els = {
            daysPassed: document.querySelector('[data-bind="daysPassedText"]'),
            progressPerc: document.querySelector('[data-bind="progressPercent"]'),
            progressBar: document.querySelector('[data-bind="progressBar"]'),
            timerTime: document.querySelector('[data-bind="timerTime"]'),
            timerStatus: document.querySelector('[data-bind="timerStatus"]'),
            btnToggle: document.getElementById('btn-toggle'),
            btnReset: document.getElementById('btn-reset'),
            btnSmart: document.getElementById('btn-smart-start'),
            checkAuto: document.getElementById('check-autostart'),
            timerModes: document.getElementById('timer-modes-container'),
            timeline: document.getElementById('timeline-visual'),
            workspace: document.getElementById('timer-view'),
            stats: {
                daysLeft: document.querySelector('[data-bind="daysLeft"]'),
                effHours: document.querySelector('[data-bind="effectiveHours"]'),
                focusHours: document.querySelector('[data-bind="focusHours"]'),
                resSeconds: document.querySelector('[data-bind="resourceSeconds"]'),
                resBattery: document.querySelector('[data-bind="resourceBattery"]'),
                streak: document.getElementById('streak-value'),
                streakCard: document.getElementById('streak-card')
            }
        };
        if (Notification.permission !== "granted") Notification.requestPermission();
    }

    init() {
        this.timer.on('update', (state) => this.renderTimer(state));
        this.timer.on('sound', () => this.sound.play());
        this.timer.on('notify', (msg) => this._sendNotification(msg));
        this.timer.on('complete', (data) => this._handleComplete(data));

        this.renderGlobalStats();
        this.renderModes();
        this.renderHeatmap();
        this.timer.emit('update', this.timer.state);

        this.els.btnToggle.onclick = () => {
            if (this.timer.state.smartStartTarget) this.timer.start();
            else this.timer.state.isRunning ? this.timer.pause() : this.timer.start();
        };
        this.els.btnReset.onclick = () => { if (confirm('Сбросить таймер?')) this.timer.reset(); };
        this.els.btnSmart.onclick = () => {
            if (this.timer.state.smartStartTarget) this.timer.cancelSmartStart();
            else {
                const t = this.timer.activateSmartStart();
                if (!t) alert("Нет красивого времени в ближайшие 3 часа.");
            }
        };
        this.els.checkAuto.checked = this.timer.state.autoStart;
        this.els.checkAuto.onchange = (e) => this.timer.toggleAutoStart(e.target.checked);
        setInterval(() => this.renderGlobalStats(), 1000);
        this._setupModal();
    }

    _handleComplete(data) {
        if (data.minutesEarned > 0) {
            const today = DateUtils.getLocalDateKey();
            this.stats.addMinutes(today, data.minutesEarned);
            this.renderHeatmap();
            this.renderGlobalStats();
        }
    }

    _sendNotification({ title, body }) {
        if (Notification.permission === "granted") { new Notification(title, { body }); }
    }

    _updateFavicon(emoji) {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">${emoji}</text></svg>`;
        const url = `data:image/svg+xml,${encodeURIComponent(svg)}`;
        const link = document.getElementById('favicon');
        if (link) link.href = url;
    }

    // --- RENDER LOGIC ---
    renderTimer(state) {
        // 1. Critical Update (Sync, works in bg)
        this._updateTabState(state);
        // 2. Heavy Update (rAF, throttled in bg)
        requestAnimationFrame(() => { this._renderDOM(state); });
    }

    _updateTabState(state) {
        let modeIcon = '⏳';
        if (state.timeLeft === 0) modeIcon = '✅';
        else if (state.mode === 'work') modeIcon = '🧠';
        else if (state.mode === 'break') modeIcon = '☕';

        this._updateFavicon(modeIcon);
        const timeString = DateUtils.formatTime(state.timeLeft);
        document.title = `${timeString} | Clean Dish`;
    }

    _renderDOM(state) {
        if (state.smartStartTarget) {
            const now = Date.now();
            const diff = Math.max(0, Math.ceil((state.smartStartTarget - now) / 1000));
            this.els.timerTime.textContent = DateUtils.formatTime(diff);
            const d = new Date(state.smartStartTarget);
            const h = d.getHours().toString().padStart(2, '0');
            const m = d.getMinutes().toString().padStart(2, '0');
            this.els.timerStatus.textContent = `СТАРТ В ${h}:${m}`;
            this.els.workspace.classList.add('smart-waiting');
            this.els.btnSmart.textContent = '❌ Отмена';
            this.els.btnSmart.classList.add('is-waiting');
            this.els.btnToggle.textContent = 'START NOW';
            this.els.btnToggle.classList.remove('is-paused');
            this._renderTimeline(state);
            return;
        }

        this.els.workspace.classList.remove('smart-waiting');
        this.els.btnSmart.textContent = '🧠 Smart';
        this.els.btnSmart.classList.remove('is-waiting');
        this.els.timerTime.textContent = DateUtils.formatTime(state.timeLeft);

        let statusText = state.mode === 'work' ? 'Глубокий Фокус' : 'Перезагрузка';
        if (state.customLabel) statusText = state.customLabel;
        this.els.timerStatus.textContent = statusText;

        if (state.isRunning) {
            this.els.btnToggle.textContent = 'PAUSE';
            this.els.btnToggle.classList.add('is-paused');
            this.els.btnSmart.style.opacity = '0.3';
            this.els.btnSmart.style.pointerEvents = 'none';
        } else {
            this.els.btnToggle.textContent = 'START';
            this.els.btnToggle.classList.remove('is-paused');
            this.els.btnSmart.style.opacity = '1';
            this.els.btnSmart.style.pointerEvents = 'auto';
        }
        this._renderTimeline(state);
    }

    _renderTimeline(state) {
        const scheme = CONFIG.schemes[state.schemeKey];
        if (this.lastSchemeKey !== state.schemeKey) {
            this.els.timeline.innerHTML = '';
            let steps = [];
            if (scheme.timeline) {
                steps = scheme.timeline.map((s) => ({ type: s.type, minutes: s.minutes, label: s.minutes + 'm' }));
            } else {
                for (let i = 0; i < scheme.cycles; i++) {
                    steps.push({ type: 'work', minutes: scheme.work, label: scheme.work + 'm' });
                    if (i < scheme.cycles - 1 || state.schemeKey === 'pomodoro') {
                        steps.push({ type: 'break', minutes: scheme.break, label: scheme.break + 'm' });
                    }
                }
            }
            steps.forEach(step => {
                const el = document.createElement('div');
                el.className = `timeline-step type-${step.type}`;
                const w = Math.max(30, Math.min(80, step.minutes * 1.5));
                el.innerHTML = `<div class="step-bar" style="width: ${w}px;"></div><div class="step-label">${step.label}</div>`;
                this.els.timeline.appendChild(el);
            });
            this.lastSchemeKey = state.schemeKey;
        }
        let currentIndex = scheme.timeline ? state.stepIndex : ((state.cycle - 1) * 2 + (state.mode === 'break' ? 1 : 0));
        const children = this.els.timeline.children;
        for (let i = 0; i < children.length; i++) {
            children[i].className = children[i].className.replace(/is-active|is-done/g, '').trim();
            if (i === currentIndex) children[i].classList.add('is-active');
            else if (i < currentIndex) children[i].classList.add('is-done');
        }
    }

    renderGlobalStats() {
        const now = new Date();
        const start = CONFIG.dates.start;
        const end = CONFIG.dates.deadline;
        const total = end - start;
        const pass = now - start;
        const left = end - now;
        if (left <= 0) return;

        const trueLeft = DateUtils.calculateResource(now, end);
        const totalRes = DateUtils.calculateResource(start, end);

        this.els.daysPassed.innerHTML = `Прошло: <b>${Math.floor(pass / 86400000)} из ${Math.floor(total / 86400000)}</b> дней`;
        const perc = Math.min(100, (pass / total) * 100).toFixed(1);
        this.els.progressPerc.textContent = perc + '%';
        this.els.progressBar.style.width = perc + '%';
        let color = '#2ea043'; if (perc > 50) color = '#d29922'; if (perc > 80) color = '#f85149';
        this.els.progressBar.style.backgroundColor = color;

        this.els.stats.daysLeft.textContent = Math.ceil(left / 86400000);
        this.els.stats.effHours.textContent = DateUtils.formatNumber(Math.floor(trueLeft / 3600));
        this.els.stats.resSeconds.textContent = DateUtils.formatNumber(Math.floor(trueLeft));
        this.els.stats.resBattery.style.width = ((trueLeft / totalRes) * 100) + '%';

        const streak = this.stats.getStreak();
        this.els.stats.streak.textContent = `${streak} дней`;
        if (streak === 0) {
            this.els.stats.streakCard.classList.add('is-broken');
            this.els.stats.streakCard.querySelector('.streak-icon').textContent = '🧊';
        } else {
            this.els.stats.streakCard.classList.remove('is-broken');
            this.els.stats.streakCard.querySelector('.streak-icon').textContent = '🔥';
        }
        const totalMins = this.stats.getTotalMinutes();
        this.els.stats.focusHours.textContent = DateUtils.formatNumber((totalMins / 60).toFixed(1));
    }

    renderModes() {
        this.els.timerModes.innerHTML = '';
        Object.keys(CONFIG.schemes).forEach(key => {
            const btn = document.createElement('button');
            btn.className = `mode-btn ${key === this.timer.state.schemeKey ? 'active' : ''}`;
            btn.textContent = CONFIG.schemes[key].title;
            btn.onclick = () => {
                if (this.timer.state.isRunning && !confirm('Сменить режим во время работы?')) return;
                this.timer.setScheme(key);
                this.renderModes();
            };
            this.els.timerModes.appendChild(btn);
        });
    }

    renderHeatmap() { this.heatmap.render(this.stats.getHistory(), CONFIG.dates.start, CONFIG.dates.deadline); }

    _setupModal() {
        const m = document.getElementById('modal-entry');
        const d = document.getElementById('input-date');
        const min = document.getElementById('input-minutes');
        document.getElementById('btn-edit-history').onclick = () => { m.classList.remove('hidden'); d.value = DateUtils.getLocalDateKey(); };
        document.getElementById('btn-cancel-entry').onclick = () => m.classList.add('hidden');
        document.getElementById('btn-save-entry').onclick = () => {
            if (d.value && min.value) {
                this.stats.setMinutes(d.value, min.value);
                this.renderHeatmap(); this.renderGlobalStats(); m.classList.add('hidden');
            }
        };
        document.getElementById('btn-download-backup').onclick = () => {
            const data = this.stats.getHistory();
            const a = document.createElement('a');
            a.href = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(data));
            a.download = `backup_${DateUtils.getLocalDateKey()}.json`;
            document.body.appendChild(a); a.click(); a.remove();
        };
    }
}

// --- AUTO MIGRATION LOGIC (v1 -> v2) ---
const runMigration = () => {
    const v2Data = localStorage.getItem(CONFIG.storage.historyKey);
    const v2State = localStorage.getItem(CONFIG.storage.stateKey);

    // 1. Migrate History
    if (!v2Data) {
        const v1Data = localStorage.getItem('cleandish_data_v1'); // Old hardcoded key
        if (v1Data) {
            console.info('📦 Migration: Importing History from v1...');
            localStorage.setItem(CONFIG.storage.historyKey, v1Data);
        }
    }

    // 2. Check for Legacy State Scheme Issue ("4hours" -> "balanced_4h")
    // Only runs if no state exists yet to avoid overwriting current state
    if (!v2State) {
        const v1StateRaw = localStorage.getItem('cleandish_timer_state_v1');
        if (v1StateRaw) {
            try {
                const v1State = JSON.parse(v1StateRaw);
                // Smart Mapping: if old scheme was "4hours", set to "balanced_4h" in v2 default
                if (v1State.schemeKey === '4hours') {
                    console.info('📦 Migration: Mapping "4hours" to "balanced_4h"');
                    // We don't port the whole state (too risky), just pre-seed the V2 state with correct scheme
                    const seedState = {
                        schemeKey: 'balanced_4h', mode: 'work', timeLeft: 2700, cycle: 1, stepIndex: 0,
                        customLabel: null, isRunning: false, autoStart: v1State.autoStart || false
                    };
                    localStorage.setItem(CONFIG.storage.stateKey, JSON.stringify(seedState));
                }
            } catch (e) { console.error('Migration Warning', e); }
        }
    }
};

document.addEventListener('DOMContentLoaded', () => {
    runMigration(); // Run before init

    const statsManager = new StatsManager();
    const timerEngine = new TimerEngine();
    const ui = new UIManager(timerEngine, statsManager);
    ui.init();
    console.log('🚀 CLEAN DISH v2.0 initialized.');
});