/**
 * CLEAN DISH | Roadmap 2026
 * Architecture: Modular Class-Based
 * Author: You & Gemini
 */

const CONFIG = {
    dates: {
        start: new Date('2026-01-01T00:00:00'),
        deadline: new Date('2026-04-26T23:59:59'),
    },
    resource: { weekdayHours: 7, weekendHours: 2 },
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
    },
    audio: { beep: 'https://actions.google.com/sounds/v1/alarms/beep_short.ogg' }
};

const Utils = {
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
        for (let h of [currentH, currentH + 1]) {
            [0, 15, 30, 45].forEach(m => candidates.push({ h, m }));
            const hMod = h % 24;
            if (hMod < 60) {
                if (!candidates.some(c => c.h === h && c.m === hMod)) candidates.push({ h, m: hMod });
            }
        }
        const validDates = candidates.map(c => {
            const d = new Date(now);
            d.setHours(c.h); d.setMinutes(c.m); d.setSeconds(0); d.setMilliseconds(0);
            return d;
        }).filter(d => d > now).sort((a, b) => a - b);
        return validDates.length > 0 ? validDates[0] : null;
    }
};

class StorageManager {
    constructor() { this.KEY = 'cleandish_data_v1'; }
    getAll() { const raw = localStorage.getItem(this.KEY); return raw ? JSON.parse(raw) : {}; }
    saveDay(dateStr, minutes) { const data = this.getAll(); data[dateStr] = parseInt(minutes); localStorage.setItem(this.KEY, JSON.stringify(data)); }
    addMinutesToToday(minutes) {
        const todayKey = Utils.getLocalDateKey(); const data = this.getAll();
        data[todayKey] = (data[todayKey] || 0) + minutes;
        localStorage.setItem(this.KEY, JSON.stringify(data));
    }
    getTotalMinutes() { return Object.values(this.getAll()).reduce((acc, val) => acc + val, 0); }
    getStreak() {
        const data = this.getAll(); let streak = 0; let d = new Date();
        if (data[Utils.getLocalDateKey(d)] > 0) streak++;
        while (true) {
            d.setDate(d.getDate() - 1);
            if (data[Utils.getLocalDateKey(d)] > 0) streak++; else break;
        }
        return streak;
    }
}

class TimerEngine {
    constructor(onTick, onComplete) {
        this.STORAGE_KEY = 'cleandish_timer_state_v1';
        this.state = {
            schemeKey: 'balanced_4h', mode: 'work', timeLeft: 0, cycle: 1, stepIndex: 0,
            customLabel: null, isRunning: false, autoStart: false, targetEndTime: null, smartStartTarget: null
        };
        this.intervalId = null; this.onTick = onTick; this.onComplete = onComplete;
        this._restoreState();
    }
    _persist() { localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.state)); }
    setScheme(key) { if (!CONFIG.schemes[key]) return; this.state.schemeKey = key; this.state.smartStartTarget = null; this.reset(); }
    toggleAutoStart(isEnable) { this.state.autoStart = isEnable; this._persist(); }

    activateSmartStart() {
        if (this.state.isRunning) return null;
        const target = Utils.getNextBeautifulTime();
        if (target) {
            this.state.smartStartTarget = target.getTime();
            this._persist(); this._startInterval(); this.onTick(this.state);
            return target;
        }
        return null;
    }
    cancelSmartStart() { this.state.smartStartTarget = null; this._persist(); this.pause(); this.onTick(this.state); }

    start() {
        this.state.smartStartTarget = null;
        if (this.state.isRunning) return;
        this.state.isRunning = true;
        this.state.targetEndTime = Date.now() + (this.state.timeLeft * 1000);
        this._persist(); this._startInterval(); this.onTick(this.state);
    }
    pause() {
        this.state.isRunning = false; this.state.targetEndTime = null; this.state.smartStartTarget = null;
        this._persist(); clearInterval(this.intervalId); this.onTick(this.state);
    }
    reset() {
        this.pause(); this.state.cycle = 1; this.state.stepIndex = 0; this.state.mode = 'work';
        this.state.smartStartTarget = null;
        this._initTimeForMode(); this._persist(); this.onTick(this.state);
    }
    _startInterval() { clearInterval(this.intervalId); this.intervalId = setInterval(() => this._tick(), 200); }

    _restoreState() {
        const savedRaw = localStorage.getItem(this.STORAGE_KEY);
        if (savedRaw) {
            try {
                const saved = JSON.parse(savedRaw); this.state = { ...this.state, ...saved };
                if (!CONFIG.schemes[this.state.schemeKey]) { this.state.schemeKey = 'balanced_4h'; this.reset(); return; }
                const now = Date.now();
                if (this.state.isRunning && this.state.targetEndTime) {
                    const delta = Math.ceil((this.state.targetEndTime - now) / 1000);
                    if (delta > 0) { this.state.timeLeft = delta; this._startInterval(); }
                    else { this.state.timeLeft = 0; this.state.isRunning = false; this.state.targetEndTime = null; this._handleCycleComplete(); return; }
                } else if (this.state.smartStartTarget) {
                    if (this.state.smartStartTarget > now) this._startInterval();
                    else { this.state.smartStartTarget = null; this._persist(); }
                }
            } catch (e) { this._initTimeForMode(); }
        } else { this._initTimeForMode(); }
    }

    _initTimeForMode() {
        const scheme = CONFIG.schemes[this.state.schemeKey];
        if (scheme.timeline) {
            const step = scheme.timeline[this.state.stepIndex];
            if (step) {
                this.state.mode = step.type; this.state.timeLeft = Math.floor(step.minutes * 60);
                this.state.customLabel = step.label; this.state.cycle = this.state.stepIndex + 1;
            } else this.state.timeLeft = 0;
        } else {
            const minutes = this.state.mode === 'work' ? scheme.work : scheme.break;
            this.state.timeLeft = Math.floor(minutes * 60); this.state.customLabel = null;
        }
    }

    _tick() {
        const now = Date.now();
        if (this.state.smartStartTarget) {
            if (this.state.smartStartTarget - now <= 0) {
                this.state.smartStartTarget = null;
                const audio = new Audio(CONFIG.audio.beep); audio.play().catch(() => { });
                if (Notification.permission === "granted") new Notification("Clean Dish", { body: "Пора! Время наступило." });
                this.start();
            } else { this.onTick(this.state); }
            return;
        }
        if (!this.state.isRunning || !this.state.targetEndTime) return;
        const secondsLeft = Math.ceil((this.state.targetEndTime - now) / 1000);
        if (secondsLeft !== this.state.timeLeft) {
            this.state.timeLeft = secondsLeft;
            if (this.state.timeLeft < 0) this.state.timeLeft = 0;
            this.onTick(this.state);
            if (this.state.timeLeft <= 0) this._handleCycleComplete();
        }
    }

    _handleCycleComplete() {
        clearInterval(this.intervalId); this.state.isRunning = false; this.state.targetEndTime = null;
        const audio = new Audio(CONFIG.audio.beep); audio.play().catch(() => { });
        const scheme = CONFIG.schemes[this.state.schemeKey];
        let minutesEarned = 0; let sessionFinished = false;

        if (scheme.timeline) {
            const step = scheme.timeline[this.state.stepIndex];
            if (step.type === 'work') minutesEarned = step.minutes;
            this.state.stepIndex++;
            if (this.state.stepIndex >= scheme.timeline.length) { sessionFinished = true; this.state.stepIndex = 0; }
        } else {
            if (this.state.mode === 'work') {
                minutesEarned = scheme.work;
                if (this.state.cycle >= scheme.cycles) {
                    if (this.state.schemeKey !== 'pomodoro') { sessionFinished = true; this.state.cycle = 1; this.state.mode = 'work'; }
                    else this.state.mode = 'break';
                } else this.state.mode = 'break';
            } else {
                if (this.state.schemeKey === 'pomodoro' && this.state.cycle >= scheme.cycles) { sessionFinished = true; this.state.cycle = 1; this.state.mode = 'work'; }
                else { this.state.mode = 'work'; this.state.cycle++; }
            }
        }

        this._initTimeForMode(); this._persist();
        this.onComplete({ ...this.state, mode: sessionFinished ? 'done' : this.state.mode, minutesEarned });
        const nextLabel = this.state.customLabel || (this.state.mode === 'work' ? 'FOCUS' : 'BREAK');
        if (sessionFinished) this._notify("Сессия завершена!");
        else if (this.state.autoStart) { this._notify(`Смена: ${nextLabel}`); this.start(); }
        else alert(`Этап завершен. Далее: ${nextLabel}`);
    }
    _notify(msg) {
        if (Notification.permission === "granted") new Notification("Clean Dish", { body: msg });
        else setTimeout(() => alert(msg), 100);
    }
}

class UIManager {
    constructor() {
        this.els = {
            daysPassed: document.querySelector('[data-bind="daysPassedText"]'),
            progressPerc: document.querySelector('[data-bind="progressPercent"]'),
            progressBar: document.querySelector('[data-bind="progressBar"]'),
            timerTime: document.querySelector('[data-bind="timerTime"]'),
            timerStatus: document.querySelector('[data-bind="timerStatus"]'),
            btnToggle: document.getElementById('btn-toggle'),
            daysLeft: document.querySelector('[data-bind="daysLeft"]'),
            effHours: document.querySelector('[data-bind="effectiveHours"]'),
            focusHours: document.querySelector('[data-bind="focusHours"]'),
            resSeconds: document.querySelector('[data-bind="resourceSeconds"]'),
            resBattery: document.querySelector('[data-bind="resourceBattery"]'),
            timerModes: document.getElementById('timer-modes-container'),
            heatmap: document.getElementById('heatmap-grid'),
            tooltip: document.getElementById('custom-tooltip'),
            streakValue: document.getElementById('streak-value'),
            streakCard: document.getElementById('streak-card'),
            timelineVisual: document.getElementById('timeline-visual'),
            btnSmart: document.getElementById('btn-smart-start'),
            timerWorkspace: document.getElementById('timer-view')
        };
        this.lastSchemeKey = null;
        if (Notification.permission !== "granted") Notification.requestPermission();
        const squares = document.querySelectorAll('.heatmap-legend .heatmap-square');
        squares.forEach(sq => {
            sq.addEventListener('mousemove', (e) => {
                const text = sq.getAttribute('data-tooltip'); if (!text) return;
                this.els.tooltip.style.display = 'block'; this.els.tooltip.style.left = (e.clientX - 20) + 'px'; this.els.tooltip.style.top = (e.clientY - 35) + 'px'; this.els.tooltip.innerHTML = text;
            });
            sq.addEventListener('mouseleave', () => { this.els.tooltip.style.display = 'none'; });
        });
    }

    renderGlobalStats(stats) {
        this.els.daysPassed.innerHTML = `Прошло: <b>${stats.daysPassed} из ${stats.totalDays}</b> дней`;
        this.els.progressPerc.textContent = stats.percent + '%';
        this.els.progressBar.style.width = stats.percent + '%';
        let color = '#2ea043'; if (stats.percent > 50) color = '#d29922'; if (stats.percent > 80) color = '#f85149';
        this.els.progressBar.style.backgroundColor = color;
        this.els.daysLeft.textContent = stats.daysLeft;
        this.els.effHours.textContent = Utils.formatNumber(stats.effectiveHours);
        this.els.resSeconds.textContent = Utils.formatNumber(stats.resourceSeconds);
        this.els.resBattery.style.width = stats.resourcePercent + '%';
        this.els.streakValue.textContent = `${stats.streak} дней`;
        if (stats.streak === 0) { this.els.streakCard.classList.add('is-broken'); this.els.streakCard.querySelector('.streak-icon').textContent = '🧊'; }
        else { this.els.streakCard.classList.remove('is-broken'); this.els.streakCard.querySelector('.streak-icon').textContent = '🔥'; }
    }

    renderTimer(state) {
        if (state.smartStartTarget) {
            const now = Date.now();
            const diff = Math.max(0, Math.ceil((state.smartStartTarget - now) / 1000));
            this.els.timerTime.textContent = Utils.formatTime(diff);
            const d = new Date(state.smartStartTarget);
            const h = d.getHours().toString().padStart(2, '0'); const m = d.getMinutes().toString().padStart(2, '0');
            this.els.timerStatus.textContent = `СТАРТ В ${h}:${m}`;
            this.els.timerWorkspace.classList.add('smart-waiting');
            this.els.btnSmart.textContent = '❌ Отмена';
            this.els.btnSmart.classList.add('is-waiting');
            this.els.btnToggle.textContent = 'START NOW';
            this.els.btnToggle.classList.remove('is-paused');
            this.renderTimeline(state);
            return;
        } else {
            this.els.timerWorkspace.classList.remove('smart-waiting');
            this.els.btnSmart.textContent = '🧠 Smart';
            this.els.btnSmart.classList.remove('is-waiting');
        }

        this.els.timerTime.textContent = Utils.formatTime(state.timeLeft);
        document.title = `${Utils.formatTime(state.timeLeft)} | Clean Dish`;
        let status = state.mode === 'work' ? 'Глубокий Фокус' : 'Перезагрузка';
        if (state.customLabel) status = state.customLabel;
        this.els.timerStatus.textContent = status;
        this.renderTimeline(state);

        if (state.isRunning) {
            this.els.btnToggle.textContent = 'PAUSE'; this.els.btnToggle.classList.add('is-paused');
            this.els.btnSmart.style.opacity = '0.3'; this.els.btnSmart.style.pointerEvents = 'none';
        } else {
            this.els.btnToggle.textContent = 'START'; this.els.btnToggle.classList.remove('is-paused');
            this.els.btnSmart.style.opacity = '1'; this.els.btnSmart.style.pointerEvents = 'auto';
        }
    }

    renderTimeline(state) {
        const container = this.els.timelineVisual;
        if (!container) return;
        const scheme = CONFIG.schemes[state.schemeKey];
        let steps = [];
        if (scheme.timeline) {
            steps = scheme.timeline.map((s, i) => ({ type: s.type, minutes: s.minutes, label: s.minutes + 'm', fullLabel: s.label || s.type.toUpperCase(), index: i }));
        } else {
            for (let i = 0; i < scheme.cycles; i++) {
                steps.push({ type: 'work', minutes: scheme.work, label: scheme.work + 'm', fullLabel: `CYCLE ${i + 1} WORK`, index: steps.length });
                if (i < scheme.cycles - 1 || state.schemeKey === 'pomodoro') {
                    steps.push({ type: 'break', minutes: scheme.break, label: scheme.break + 'm', fullLabel: `CYCLE ${i + 1} BREAK`, index: steps.length });
                }
            }
        }
        const shouldRebuild = (this.lastSchemeKey !== state.schemeKey) || (container.children.length !== steps.length);
        if (shouldRebuild) {
            container.innerHTML = '';
            steps.forEach((step) => {
                const el = document.createElement('div'); el.className = `timeline-step type-${step.type}`;
                const w = Math.max(30, Math.min(80, step.minutes * 1.5));
                el.innerHTML = `<div class="step-bar" style="width: ${w}px;"></div><div class="step-label">${step.label}</div>`;
                el.title = `${step.fullLabel} (${step.minutes} мин)`;
                container.appendChild(el);
            });
            this.lastSchemeKey = state.schemeKey;
        }
        let currentIndex = scheme.timeline ? state.stepIndex : ((state.cycle - 1) * 2 + (state.mode === 'break' ? 1 : 0));
        for (let i = 0; i < container.children.length; i++) {
            const el = container.children[i]; el.classList.remove('is-active', 'is-done');
            if (i === currentIndex) el.classList.add('is-active'); else if (i < currentIndex) el.classList.add('is-done');
        }
    }

    generateModeButtons(currentKey, onClick) {
        this.els.timerModes.innerHTML = '';
        Object.keys(CONFIG.schemes).forEach(key => {
            const btn = document.createElement('button');
            btn.className = `mode-btn ${key === currentKey ? 'active' : ''}`;
            btn.textContent = CONFIG.schemes[key].title;
            btn.onclick = () => onClick(key);
            this.els.timerModes.appendChild(btn);
        });
    }

    renderHeatmap(history, start, end) {
        const grid = this.els.heatmap; const months = document.getElementById('heatmap-months');
        grid.innerHTML = ''; months.innerHTML = '';
        const now = new Date(); let curr = new Date(start); curr.setDate(curr.getDate() - curr.getDay());
        let wIdx = 0; let lMonth = -1;
        while (curr <= end) {
            if (curr.getDay() === 0) {
                const m = curr.getMonth();
                if (m !== lMonth) {
                    if (wIdx > 0 || m !== 11) {
                        const lbl = document.createElement('div'); lbl.className = 'month-label';
                        lbl.textContent = curr.toLocaleDateString('ru-RU', { month: 'short' }).replace('.', '');
                        lbl.style.left = `${wIdx * 14}px`; months.appendChild(lbl);
                    }
                    lMonth = m;
                }
                wIdx++;
            }
            const sq = document.createElement('div'); sq.className = 'heatmap-square';
            const k = Utils.getLocalDateKey(curr); const min = history[k] || 0; const h = min / 60;
            let l = 0; if (h >= 6) l = 5; else if (h >= 4.5) l = 4; else if (h >= 3) l = 3; else if (h >= 1.5) l = 2; else if (h > 0) l = 1;
            sq.dataset.level = l;
            if (curr.toDateString() === now.toDateString()) { sq.classList.add('is-today'); setTimeout(() => sq.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }), 500); }
            const ds = curr.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', weekday: 'short' });
            sq.onmousemove = (e) => { this.els.tooltip.style.display = 'block'; this.els.tooltip.style.left = (e.clientX - 20) + 'px'; this.els.tooltip.style.top = (e.clientY - 35) + 'px'; this.els.tooltip.innerHTML = `<b>${ds}</b><br>${h.toFixed(1)} ч.`; };
            sq.onmouseleave = () => { this.els.tooltip.style.display = 'none'; };
            grid.appendChild(sq); curr.setDate(curr.getDate() + 1);
        }
    }
}

class CleanDishApp {
    constructor() {
        this.storage = new StorageManager(); this.ui = new UIManager();
        this.timer = new TimerEngine((s) => this.ui.renderTimer(s), (r) => this.handleComplete(r));
        this.init();
    }
    handleComplete(r) {
        if ((r.mode === 'work' || r.mode === 'done') && r.minutesEarned > 0) {
            this.storage.addMinutesToToday(r.minutesEarned); this.refreshData();
        }
    }
    init() {
        this.updateStats(); this.refreshData();
        const auto = document.getElementById('check-autostart');
        auto.checked = this.timer.state.autoStart;
        auto.onchange = (e) => this.timer.toggleAutoStart(e.target.checked);
        this.refreshModes(); this.setupModal();

        document.getElementById('btn-toggle').onclick = () => {
            if (this.timer.state.smartStartTarget) this.timer.start();
            else this.timer.state.isRunning ? this.timer.pause() : this.timer.start();
        };
        document.getElementById('btn-smart-start').onclick = () => {
            if (this.timer.state.smartStartTarget) this.timer.cancelSmartStart();
            else {
                const t = this.timer.activateSmartStart();
                if (!t) alert("Нет подходящего времени в ближайшие 2 часа.");
            }
        };
        document.getElementById('btn-reset').onclick = () => { if (confirm('Сброс?')) this.timer.reset(); };
        setInterval(() => this.updateStats(), 1000);
    }
    setupModal() {
        const m = document.getElementById('modal-entry'); const d = document.getElementById('input-date'); const min = document.getElementById('input-minutes');
        document.getElementById('btn-edit-history').onclick = () => { m.classList.remove('hidden'); d.value = Utils.getLocalDateKey(); };
        document.getElementById('btn-cancel-entry').onclick = () => m.classList.add('hidden');
        document.getElementById('btn-save-entry').onclick = () => {
            if (d.value && min.value) { this.storage.saveDay(d.value, min.value); this.refreshData(); m.classList.add('hidden'); }
        };
        document.getElementById('btn-download-backup').onclick = () => {
            const a = document.createElement('a'); a.href = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(this.storage.getAll()));
            a.download = "backup_" + Utils.getLocalDateKey() + ".json"; document.body.appendChild(a); a.click(); a.remove();
        };
    }
    refreshData() {
        const h = this.storage.getAll(); const tm = this.storage.getTotalMinutes();
        this.ui.renderHeatmap(h, CONFIG.dates.start, CONFIG.dates.deadline);
        document.querySelector('[data-bind="focusHours"]').textContent = Utils.formatNumber((tm / 60).toFixed(1));
    }
    refreshModes() {
        this.ui.generateModeButtons(this.timer.state.schemeKey, (k) => {
            if (this.timer.state.isRunning && !confirm('Сменить?')) return;
            this.timer.setScheme(k); localStorage.setItem('cleandish_scheme', k); this.refreshModes();
        });
    }
    updateStats() {
        const now = new Date(); const start = CONFIG.dates.start; const end = CONFIG.dates.deadline;
        const total = end - start; const pass = now - start; const left = end - now;
        if (left <= 0) return;
        const res = Utils.calculateResource(start, end);
        const tom = new Date(now); tom.setDate(tom.getDate() + 1);
        const fut = Utils.calculateResource(tom, end);
        const day = now.getDay(); const cap = ((day === 0 || day === 6) ? CONFIG.resource.weekendHours : CONFIG.resource.weekdayHours) * 3600;
        const ratio = (now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()) / 86400;
        const todayLeft = Math.max(0, cap * (1 - ratio));
        const trueLeft = Math.floor(fut + todayLeft);
        this.ui.renderGlobalStats({
            daysPassed: Math.floor(pass / 86400000), totalDays: Math.floor(total / 86400000), daysLeft: Math.ceil(left / 86400000),
            percent: Math.min(100, (pass / total) * 100).toFixed(1), resourceSeconds: trueLeft,
            effectiveHours: Math.floor(trueLeft / 3600), resourcePercent: (trueLeft / res) * 100, streak: this.storage.getStreak()
        });
    }
}

document.addEventListener('DOMContentLoaded', () => new CleanDishApp());