/**
 * CLEAN DISH | Roadmap 2026
 * Architecture: Modular Class-Based
 * Author: You & Gemini
 */

/* =========================================
   1. CONFIGURATION
   ========================================= */
const CONFIG = {
    dates: {
        start: new Date('2026-01-01T00:00:00'),
        deadline: new Date('2026-04-26T23:59:59'),
    },
    resource: {
        weekdayHours: 7,
        weekendHours: 2,
    },
    schemes: {
        // --- 1. SMART SCENARIOS (Timeline based) ---
        'deep_flow': {
            title: '🧘 Deep Flow (3h)',
            work: 80,
            break: 20,
            cycles: 2
        },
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

        // --- 2. STANDARD BLOCKS ---
        'balanced_4h': { title: '⚖️ Balanced (4h)', work: 45, break: 20, cycles: 4 },
        'intense_3h': { title: '🔥 Intense (3h)', work: 50, break: 15, cycles: 3 },
        'task_2h': { title: '🎯 Task Block (2h)', work: 50, break: 20, cycles: 2 },

        // --- 3. EXTREMES ---
        'hard_mode': { title: '🏔️ Hard Mode (6h)', work: 50, break: 12, cycles: 6 },
        'long_run': { title: '🐢 Long Run (6h)', work: 40, break: 24, cycles: 6 },
        'sprint_90': { title: '🚀 Sprint (90m)', work: 40, break: 10, cycles: 2 },
        'pomodoro': { title: '🍅 Pomodoro', work: 25, break: 5, cycles: 2 },
    },
    audio: {
        beep: 'https://actions.google.com/sounds/v1/alarms/beep_short.ogg'
    }
};

/* =========================================
   2. UTILITIES
   ========================================= */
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
            const dailyHours = isWeekend ? CONFIG.resource.weekendHours : CONFIG.resource.weekdayHours;
            totalSeconds += dailyHours * 3600;
            current.setDate(current.getDate() + 1);
        }
        return totalSeconds;
    }
};

/* =========================================
   3. STORAGE MANAGER
   ========================================= */
class StorageManager {
    constructor() {
        this.KEY = 'cleandish_data_v1';
    }

    getAll() {
        const raw = localStorage.getItem(this.KEY);
        return raw ? JSON.parse(raw) : {};
    }

    saveDay(dateStr, minutes) {
        const data = this.getAll();
        data[dateStr] = parseInt(minutes);
        localStorage.setItem(this.KEY, JSON.stringify(data));
    }

    addMinutesToToday(minutes) {
        const todayKey = Utils.getLocalDateKey();
        const data = this.getAll();
        const current = data[todayKey] || 0;
        data[todayKey] = current + minutes;
        localStorage.setItem(this.KEY, JSON.stringify(data));
    }

    getTotalMinutes() {
        const data = this.getAll();
        return Object.values(data).reduce((acc, val) => acc + val, 0);
    }

    getStreak() {
        const data = this.getAll();
        let streak = 0;
        let d = new Date();

        const todayKey = Utils.getLocalDateKey(d);
        if (data[todayKey] && data[todayKey] > 0) {
            streak++;
        }

        while (true) {
            d.setDate(d.getDate() - 1);
            const key = Utils.getLocalDateKey(d);
            if (data[key] && data[key] > 0) {
                streak++;
            } else {
                break;
            }
        }
        return streak;
    }
}

/* =========================================
   4. TIMER ENGINE (Core Logic & Bug Fixes)
   ========================================= */
class TimerEngine {
    constructor(onTick, onComplete) {
        this.STORAGE_KEY = 'cleandish_timer_state_v1';
        this.state = {
            schemeKey: 'balanced_4h',
            mode: 'work',
            timeLeft: 0,
            cycle: 1,
            stepIndex: 0,
            customLabel: null,
            isRunning: false,
            autoStart: false,
            targetEndTime: null
        };
        this.intervalId = null;
        this.onTick = onTick;
        this.onComplete = onComplete;

        this._restoreState();
    }

    _persist() {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.state));
    }

    setScheme(key) {
        if (!CONFIG.schemes[key]) return;
        this.state.schemeKey = key;
        this.reset();
    }

    toggleAutoStart(isEnable) {
        this.state.autoStart = isEnable;
        this._persist();
    }

    start() {
        if (this.state.isRunning) return;
        this.state.isRunning = true;

        if (!this.state.targetEndTime) {
            this.state.targetEndTime = Date.now() + (this.state.timeLeft * 1000);
        } else {
            this.state.targetEndTime = Date.now() + (this.state.timeLeft * 1000);
        }

        this._persist();
        this._startInterval();
        this.onTick(this.state);
    }

    pause() {
        this.state.isRunning = false;
        this.state.targetEndTime = null;
        this._persist();
        clearInterval(this.intervalId);
        this.onTick(this.state);
    }

    reset() {
        this.pause();
        this.state.cycle = 1;
        this.state.stepIndex = 0;
        this.state.mode = 'work';
        this._initTimeForMode();
        this._persist();
        this.onTick(this.state);
    }

    _startInterval() {
        clearInterval(this.intervalId);
        this.intervalId = setInterval(() => this._tick(), 200);
    }

    _restoreState() {
        const savedRaw = localStorage.getItem(this.STORAGE_KEY);
        if (savedRaw) {
            try {
                const saved = JSON.parse(savedRaw);
                this.state = { ...this.state, ...saved };

                if (!CONFIG.schemes[this.state.schemeKey]) {
                    console.warn(`Scheme ${this.state.schemeKey} not found, resetting.`);
                    this.state.schemeKey = 'balanced_4h';
                    this.reset();
                    return;
                }

                if (this.state.isRunning && this.state.targetEndTime) {
                    const now = Date.now();
                    const deltaSeconds = Math.ceil((this.state.targetEndTime - now) / 1000);

                    if (deltaSeconds > 0) {
                        this.state.timeLeft = deltaSeconds;
                        this._startInterval();
                    } else {
                        this.state.timeLeft = 0;
                        this.state.isRunning = false;
                        this.state.targetEndTime = null;
                        this._handleCycleComplete();
                        return;
                    }
                }
            } catch (e) {
                console.error('State restore error', e);
                this._initTimeForMode();
            }
        } else {
            this._initTimeForMode();
        }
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
            } else {
                this.state.timeLeft = 0;
            }
        } else {
            const minutes = this.state.mode === 'work' ? scheme.work : scheme.break;
            this.state.timeLeft = Math.floor(minutes * 60);
            this.state.customLabel = null;
        }
    }

    _tick() {
        if (!this.state.isRunning || !this.state.targetEndTime) return;

        const now = Date.now();
        const secondsLeft = Math.ceil((this.state.targetEndTime - now) / 1000);

        if (secondsLeft !== this.state.timeLeft) {
            this.state.timeLeft = secondsLeft;
            if (this.state.timeLeft < 0) this.state.timeLeft = 0;
            this.onTick(this.state);

            if (this.state.timeLeft <= 0) {
                this._handleCycleComplete();
            }
        }
    }

    _handleCycleComplete() {
        clearInterval(this.intervalId);
        this.state.isRunning = false;
        this.state.targetEndTime = null;

        const audio = new Audio(CONFIG.audio.beep);
        audio.play().catch(e => console.log('Audio blocked', e));

        const scheme = CONFIG.schemes[this.state.schemeKey];
        let minutesEarned = 0;
        let sessionFinished = false;

        // --- ЛОГИКА ЗАВЕРШЕНИЯ ---
        if (scheme.timeline) {
            // 1. СЦЕНАРИЙ
            const currentStep = scheme.timeline[this.state.stepIndex];
            if (currentStep.type === 'work') minutesEarned = currentStep.minutes;

            this.state.stepIndex++;
            if (this.state.stepIndex >= scheme.timeline.length) {
                sessionFinished = true;
                this.state.stepIndex = 0;
            }
        } else {
            // 2. КЛАССИКА (FIX "Призрачного перерыва")
            const finishedMode = this.state.mode;

            if (finishedMode === 'work') {
                minutesEarned = scheme.work;

                // Проверяем, последний ли это цикл
                if (this.state.cycle >= scheme.cycles) {
                    // Если это НЕ Помодоро, то мы заканчиваем прямо здесь, не начиная перерыв
                    if (this.state.schemeKey !== 'pomodoro') {
                        sessionFinished = true;
                        this.state.cycle = 1;
                        this.state.mode = 'work'; // Сброс на начало для следующего раза
                    } else {
                        // Помодоро: идем на заслуженный длинный перерыв
                        this.state.mode = 'break';
                    }
                } else {
                    // Не последний цикл - идем на перерыв
                    this.state.mode = 'break';
                }
            } else {
                // Закончился перерыв
                if (this.state.schemeKey === 'pomodoro' && this.state.cycle >= scheme.cycles) {
                    // Закончился длинный перерыв Помодоро
                    sessionFinished = true;
                    this.state.cycle = 1;
                    this.state.mode = 'work';
                } else {
                    this.state.mode = 'work';
                    this.state.cycle++;
                }
            }
        }

        this._initTimeForMode();
        this._persist();

        this.onComplete({
            ...this.state,
            // Для корректного UI: если сессия завершена, режим 'done' или начальный
            mode: sessionFinished ? 'done' : this.state.mode,
            minutesEarned: minutesEarned
        });

        const nextLabel = this.state.customLabel || (this.state.mode === 'work' ? 'FOCUS' : 'BREAK');

        if (sessionFinished) {
            this._notify("Сессия завершена! Спринт закрыт.");
        } else if (this.state.autoStart) {
            this._notify(`Смена этапа: ${nextLabel}`);
            this.start();
        } else {
            alert(`Этап завершен. Следующий: ${nextLabel}`);
        }
    }

    _notify(msg) {
        if (Notification.permission === "granted") {
            new Notification("Clean Dish", { body: msg });
        } else {
            setTimeout(() => alert(msg), 100);
        }
    }
}

/* =========================================
   5. UI MANAGER (Performance Optimized)
   ========================================= */
class UIManager {
    constructor() {
        this.els = {
            daysPassed: document.querySelector('[data-bind="daysPassedText"]'),
            progressPerc: document.querySelector('[data-bind="progressPercent"]'),
            progressBar: document.querySelector('[data-bind="progressBar"]'),
            timerTime: document.querySelector('[data-bind="timerTime"]'),
            timerStatus: document.querySelector('[data-bind="timerStatus"]'),
            cycleCount: document.querySelector('[data-bind="cycleCount"]'),
            cycleType: document.querySelector('[data-bind="cycleType"]'),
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
            timelineVisual: document.getElementById('timeline-visual')
        };

        // КЭШ ДЛЯ ОПТИМИЗАЦИИ
        this.lastSchemeKey = null;

        if (Notification.permission !== "granted") Notification.requestPermission();

        const legendSquares = document.querySelectorAll('.heatmap-legend .heatmap-square');
        legendSquares.forEach(sq => {
            sq.addEventListener('mousemove', (e) => {
                const text = sq.getAttribute('data-tooltip');
                if (!text) return;
                this.els.tooltip.style.display = 'block';
                this.els.tooltip.style.left = (e.clientX - 20) + 'px';
                this.els.tooltip.style.top = (e.clientY - 35) + 'px';
                this.els.tooltip.innerHTML = text;
            });
            sq.addEventListener('mouseleave', () => {
                this.els.tooltip.style.display = 'none';
            });
        });
    }

    renderGlobalStats(stats) {
        this.els.daysPassed.innerHTML = `Прошло: <b>${stats.daysPassed} из ${stats.totalDays}</b> дней`;
        this.els.progressPerc.textContent = stats.percent + '%';
        this.els.progressBar.style.width = stats.percent + '%';

        let color = '#2ea043';
        if (stats.percent > 50) color = '#d29922';
        if (stats.percent > 80) color = '#f85149';
        this.els.progressBar.style.backgroundColor = color;

        this.els.daysLeft.textContent = stats.daysLeft;
        this.els.effHours.textContent = Utils.formatNumber(stats.effectiveHours);
        this.els.resSeconds.textContent = Utils.formatNumber(stats.resourceSeconds);
        this.els.resBattery.style.width = stats.resourcePercent + '%';

        this.els.streakValue.textContent = `${stats.streak} дней`;
        if (stats.streak === 0) {
            this.els.streakCard.classList.add('is-broken');
            this.els.streakCard.querySelector('.streak-icon').textContent = '🧊';
        } else {
            this.els.streakCard.classList.remove('is-broken');
            this.els.streakCard.querySelector('.streak-icon').textContent = '🔥';
        }
    }

    renderTimer(state) {
        const scheme = CONFIG.schemes[state.schemeKey];
        this.els.timerTime.textContent = Utils.formatTime(state.timeLeft);
        document.title = `${Utils.formatTime(state.timeLeft)} | Clean Dish`;

        let statusText = state.mode === 'work' ? 'Глубокий Фокус' : 'Перезагрузка';
        if (state.customLabel) {
            statusText = state.customLabel;
        }
        this.els.timerStatus.textContent = statusText;

        // Вызываем оптимизированный рендер
        this.renderTimeline(state);

        if (state.isRunning) {
            this.els.btnToggle.textContent = 'PAUSE';
            this.els.btnToggle.classList.add('is-paused');
        } else {
            this.els.btnToggle.textContent = 'START';
            this.els.btnToggle.classList.remove('is-paused');
        }
    }

    renderTimeline(state) {
        const container = this.els.timelineVisual;
        if (!container) return;

        const scheme = CONFIG.schemes[state.schemeKey];
        let steps = [];

        // 1. ПОДГОТОВКА ДАННЫХ (Virtual DOM)
        if (scheme.timeline) {
            steps = scheme.timeline.map((s, i) => ({
                type: s.type,
                minutes: s.minutes,
                label: s.minutes + 'm',
                fullLabel: s.label || s.type.toUpperCase(),
                index: i
            }));
        } else {
            for (let i = 0; i < scheme.cycles; i++) {
                steps.push({
                    type: 'work',
                    minutes: scheme.work,
                    label: scheme.work + 'm',
                    fullLabel: `CYCLE ${i + 1} WORK`,
                    index: steps.length
                });
                // Показываем хвост перерыва только если это не последний цикл
                // ИЛИ если это Помодоро
                if (i < scheme.cycles - 1 || state.schemeKey === 'pomodoro') {
                    steps.push({
                        type: 'break',
                        minutes: scheme.break,
                        label: scheme.break + 'm',
                        fullLabel: `CYCLE ${i + 1} BREAK`,
                        index: steps.length
                    });
                }
            }
        }

        // 2. ОТРИСОВКА (Только при изменении структуры)
        // Если схема сменилась ИЛИ количество шагов отличается (защита от багов)
        const shouldRebuild = (this.lastSchemeKey !== state.schemeKey) || (container.children.length !== steps.length);

        if (shouldRebuild) {
            container.innerHTML = '';
            steps.forEach((step) => {
                const el = document.createElement('div');
                el.className = `timeline-step type-${step.type}`;
                const width = Math.max(30, Math.min(80, step.minutes * 1.5));
                el.innerHTML = `
                    <div class="step-bar" style="width: ${width}px;"></div>
                    <div class="step-label">${step.label}</div>
                `;
                el.title = `${step.fullLabel} (${step.minutes} мин)`;
                container.appendChild(el);
            });
            this.lastSchemeKey = state.schemeKey;
        }

        // 3. ОБНОВЛЕНИЕ СОСТОЯНИЯ (Каждый тик)
        let currentIndex = 0;
        if (scheme.timeline) {
            currentIndex = state.stepIndex;
        } else {
            currentIndex = (state.cycle - 1) * 2 + (state.mode === 'break' ? 1 : 0);
        }

        // Работаем с уже существующими DOM элементами
        const children = container.children;
        for (let i = 0; i < children.length; i++) {
            const el = children[i];
            // Сброс
            el.classList.remove('is-active', 'is-done');

            // Установка
            if (i === currentIndex) {
                el.classList.add('is-active');
            } else if (i < currentIndex) {
                el.classList.add('is-done');
            }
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

    renderHeatmap(historyData, startDate, deadline) {
        // ... (Код Heatmap без изменений)
        const grid = this.els.heatmap;
        const monthsContainer = document.getElementById('heatmap-months');
        grid.innerHTML = '';
        monthsContainer.innerHTML = '';
        const now = new Date();
        let current = new Date(startDate);
        const dayOfWeek = current.getDay();
        current.setDate(current.getDate() - dayOfWeek);
        let weekIndex = 0;
        let lastMonth = -1;
        const COL_WIDTH = 14;
        while (current <= deadline) {
            if (current.getDay() === 0) {
                const currentMonth = current.getMonth();
                if (currentMonth !== lastMonth) {
                    if (weekIndex > 0 || currentMonth !== 11) {
                        const monthName = current.toLocaleDateString('ru-RU', { month: 'short' });
                        const label = document.createElement('div');
                        label.className = 'month-label';
                        label.textContent = monthName.replace('.', '');
                        label.style.left = `${weekIndex * COL_WIDTH}px`;
                        monthsContainer.appendChild(label);
                    }
                    lastMonth = currentMonth;
                }
                weekIndex++;
            }
            const square = document.createElement('div');
            square.className = 'heatmap-square';
            const dateKey = Utils.getLocalDateKey(current);
            const minutes = historyData[dateKey] || 0;
            const hours = minutes / 60;
            let level = 0;
            if (hours >= 6) level = 5;
            else if (hours >= 4.5) level = 4;
            else if (hours >= 3) level = 3;
            else if (hours >= 1.5) level = 2;
            else if (hours > 0) level = 1;
            square.dataset.level = level;
            if (current.toDateString() === now.toDateString()) {
                square.classList.add('is-today');
                setTimeout(() => {
                    square.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
                }, 500);
            }
            const dateStr = current.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', weekday: 'short' });
            square.onmousemove = (e) => {
                this.els.tooltip.style.display = 'block';
                let left = e.clientX + 10;
                if (left > window.innerWidth - 120) left = e.clientX - 110;
                this.els.tooltip.style.left = left + 'px';
                this.els.tooltip.style.top = (e.clientY + 10) + 'px';
                this.els.tooltip.innerHTML = `<b>${dateStr}</b><br>${hours > 0 ? hours.toFixed(1) + ' ч.' : 'Нет активности'}`;
            };
            square.onmouseleave = () => {
                this.els.tooltip.style.display = 'none';
            };
            grid.appendChild(square);
            current.setDate(current.getDate() + 1);
        }
    }
}

/* =========================================
   6. MAIN APP CONTROLLER
   ========================================= */
class CleanDishApp {
    constructor() {
        this.storage = new StorageManager();
        this.ui = new UIManager();

        this.timer = new TimerEngine(
            (state) => this.ui.renderTimer(state),
            (result) => this.handleTimerComplete(result)
        );

        this.init();
    }

    handleTimerComplete(result) {
        if (result.mode === 'work' || result.mode === 'done') {
            // Сохраняем только рабочее время
            if (result.minutesEarned > 0) {
                this.storage.addMinutesToToday(result.minutesEarned);
                this.refreshData();
            }
        }
    }

    init() {
        this.updateGlobalStats();
        this.refreshData();

        const checkAuto = document.getElementById('check-autostart');
        checkAuto.checked = this.timer.state.autoStart;

        checkAuto.onchange = (e) => {
            const isChecked = e.target.checked;
            this.timer.toggleAutoStart(isChecked);
        };

        this.refreshModeButtons();
        this.setupModal();

        document.getElementById('btn-toggle').onclick = () => {
            this.timer.state.isRunning ? this.timer.pause() : this.timer.start();
        };

        document.getElementById('btn-reset').onclick = () => {
            if (confirm('Сбросить таймер?')) this.timer.reset();
        };

        setInterval(() => this.updateGlobalStats(), 1000);
    }

    setupModal() {
        const modal = document.getElementById('modal-entry');
        const btnEdit = document.getElementById('btn-edit-history');
        const btnCancel = document.getElementById('btn-cancel-entry');
        const btnSave = document.getElementById('btn-save-entry');
        const inputDate = document.getElementById('input-date');
        const inputMin = document.getElementById('input-minutes');
        const btnBackup = document.getElementById('btn-download-backup');

        btnEdit.onclick = () => {
            modal.classList.remove('hidden');
            inputDate.value = Utils.getLocalDateKey();
        };

        btnCancel.onclick = () => modal.classList.add('hidden');

        btnSave.onclick = () => {
            const date = inputDate.value;
            const mins = inputMin.value;
            if (date && mins) {
                this.storage.saveDay(date, mins);
                this.refreshData();
                modal.classList.add('hidden');
            }
        };

        btnBackup.onclick = () => {
            const data = this.storage.getAll();
            const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(data, null, 2));
            const downloadAnchorNode = document.createElement('a');
            downloadAnchorNode.setAttribute("href", dataStr);
            downloadAnchorNode.setAttribute("download", "cleandish_backup_" + Utils.getLocalDateKey() + ".json");
            document.body.appendChild(downloadAnchorNode);
            downloadAnchorNode.click();
            downloadAnchorNode.remove();
        };
    }

    refreshData() {
        const history = this.storage.getAll();
        const totalMinutes = this.storage.getTotalMinutes();

        this.ui.renderHeatmap(history, CONFIG.dates.start, CONFIG.dates.deadline);

        const totalHours = (totalMinutes / 60).toFixed(1);
        document.querySelector('[data-bind="focusHours"]').textContent = Utils.formatNumber(totalHours);
    }

    refreshModeButtons() {
        this.ui.generateModeButtons(this.timer.state.schemeKey, (key) => {
            if (this.timer.state.isRunning && !confirm('Сменить режим? Прогресс будет сброшен.')) return;

            this.timer.setScheme(key);
            localStorage.setItem('cleandish_scheme', key);
            this.refreshModeButtons();
        });
    }

    updateGlobalStats() {
        const now = new Date();
        const { start, deadline } = CONFIG.dates;
        const totalMs = deadline - start;
        const passedMs = now - start;
        const leftMs = deadline - now;

        if (leftMs <= 0) return;

        const totalResource = Utils.calculateResource(start, deadline);
        const tomorrow = new Date(now); tomorrow.setDate(tomorrow.getDate() + 1);
        const futureResource = Utils.calculateResource(tomorrow, deadline);
        const day = now.getDay();
        const dailyCap = ((day === 0 || day === 6) ? CONFIG.resource.weekendHours : CONFIG.resource.weekdayHours) * 3600;
        const passedRatio = (now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()) / 86400;
        const todayLeft = Math.max(0, dailyCap * (1 - passedRatio));

        const trueSecondsLeft = Math.floor(futureResource + todayLeft);

        this.ui.renderGlobalStats({
            daysPassed: Math.floor(passedMs / (86400000)),
            totalDays: Math.floor(totalMs / (86400000)),
            daysLeft: Math.ceil(leftMs / (86400000)),
            percent: Math.min(100, (passedMs / totalMs) * 100).toFixed(1),
            resourceSeconds: trueSecondsLeft,
            effectiveHours: Math.floor(trueSecondsLeft / 3600),
            resourcePercent: (trueSecondsLeft / totalResource) * 100,
            streak: this.storage.getStreak()
        });
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const app = new CleanDishApp();
});