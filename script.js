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
        '4hours': { title: '4 hours', work: 45, break: 20, cycles: 4 },
        '3hours': { title: '3 hours', work: 50, break: 15, cycles: 3 },
        '2hours': { title: '2 hours', work: 50, break: 20, cycles: 2 },
        '6h_max': { title: '6h max', work: 50, break: 12, cycles: 6 },
        '6h_min': { title: '6h min', work: 40, break: 24, cycles: 6 },
        '90min': { title: '90 min', work: 40, break: 10, cycles: 2 },
        'classic': { title: 'Classic', work: 25, break: 5, cycles: 2 },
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

    // Получаем дату в формате YYYY-MM-DD по МЕСТНОМУ времени (важно!)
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

    // Подсчет стрика (дней подряд)
    getStreak() {
        const data = this.getAll();
        let streak = 0;
        let d = new Date();

        // Проверяем сегодня
        const todayKey = Utils.getLocalDateKey(d);
        if (data[todayKey] && data[todayKey] > 0) {
            streak++;
        }

        // Идем назад в прошлое
        while (true) {
            d.setDate(d.getDate() - 1); // Вчера, позавчера...
            const key = Utils.getLocalDateKey(d);
            if (data[key] && data[key] > 0) {
                streak++;
            } else {
                break; // Цепочка прервалась
            }
        }
        return streak;
    }
}

/* =========================================
   4. TIMER ENGINE (Persistent & Robust)
   ========================================= */
class TimerEngine {
    constructor(onTick, onComplete) {
        this.STORAGE_KEY = 'cleandish_timer_state_v1';
        this.state = {
            schemeKey: '4hours',
            mode: 'work',
            timeLeft: 0,
            cycle: 1,
            isRunning: false,
            autoStart: false,
            targetEndTime: null // Новое поле: когда таймер должен закончиться
        };
        this.intervalId = null;
        this.onTick = onTick;
        this.onComplete = onComplete;

        // Пытаемся восстановить состояние при загрузке
        this._restoreState();
    }

    // Сохранение состояния в браузер
    _persist() {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.state));
    }

    setScheme(key) {
        if (!CONFIG.schemes[key]) return;
        this.state.schemeKey = key;
        this.reset(); // Сброс сохраняет новое состояние
    }

    toggleAutoStart(isEnable) {
        this.state.autoStart = isEnable;
        this._persist();
    }

    start() {
        if (this.state.isRunning) return;

        this.state.isRunning = true;

        // Если это старт с паузы или сначала - вычисляем целевое время
        // Текущее время + сколько секунд осталось * 1000
        this.state.targetEndTime = Date.now() + (this.state.timeLeft * 1000);

        this._persist();
        this._startInterval();
        this.onTick(this.state);
    }

    pause() {
        this.state.isRunning = false;
        this.state.targetEndTime = null; // Сбрасываем цель, храним только остаток
        this._persist();
        clearInterval(this.intervalId);
        this.onTick(this.state);
    }

    reset() {
        this.pause();
        this.state.cycle = 1;
        this.state.mode = 'work';
        this._initTimeForMode();
        this._persist();
        this.onTick(this.state);
    }

    _startInterval() {
        clearInterval(this.intervalId);
        // Тикаем чаще для плавности UI
        this.intervalId = setInterval(() => this._tick(), 200);
    }

    _restoreState() {
        const savedRaw = localStorage.getItem(this.STORAGE_KEY);
        if (savedRaw) {
            try {
                const saved = JSON.parse(savedRaw);
                // Восстанавливаем поля
                this.state = { ...this.state, ...saved };

                // Если таймер был запущен, проверяем, сколько времени прошло
                if (this.state.isRunning && this.state.targetEndTime) {
                    const now = Date.now();
                    const deltaSeconds = Math.ceil((this.state.targetEndTime - now) / 1000);

                    if (deltaSeconds > 0) {
                        // Таймер все еще идет
                        this.state.timeLeft = deltaSeconds;
                        this._startInterval();
                    } else {
                        // Таймер истек, пока браузер был закрыт
                        this.state.timeLeft = 0;
                        this.state.isRunning = false;
                        this.state.targetEndTime = null;
                        // Можно автоматически завершить цикл, но лучше дать пользователю нажать кнопку,
                        // чтобы он увидел, что произошло. Пока просто покажем 00:00
                        this._handleCycleComplete();
                        return;
                    }
                }
            } catch (e) {
                console.error('Ошибка восстановления таймера', e);
            }
        } else {
            // Если сохранений нет, инициализируем дефолт
            this._initTimeForMode();
        }
    }

    _initTimeForMode() {
        const scheme = CONFIG.schemes[this.state.schemeKey];
        const minutes = this.state.mode === 'work' ? scheme.work : scheme.break;
        this.state.timeLeft = Math.floor(minutes * 60);
    }

    _tick() {
        if (!this.state.isRunning || !this.state.targetEndTime) return;

        const now = Date.now();
        // Математика: Цель - Сейчас = Остаток
        const secondsLeft = Math.ceil((this.state.targetEndTime - now) / 1000);

        if (secondsLeft !== this.state.timeLeft) {
            this.state.timeLeft = secondsLeft;

            // Защита от лишних перерисовок и отрицательных чисел
            if (this.state.timeLeft < 0) this.state.timeLeft = 0;

            this.onTick(this.state);

            if (this.state.timeLeft <= 0) {
                this._handleCycleComplete();
            }
        }
    }

    _handleCycleComplete() {
        // Очищаем интервал сразу
        clearInterval(this.intervalId);
        this.state.isRunning = false;
        this.state.targetEndTime = null;

        const audio = new Audio(CONFIG.audio.beep);
        audio.play().catch(e => console.log('Audio blocked', e));

        const scheme = CONFIG.schemes[this.state.schemeKey];
        const finishedMode = this.state.mode;
        let minutesEarned = 0;
        let sessionFinished = false;

        if (this.state.mode === 'work') {
            minutesEarned = scheme.work;
            this.state.mode = 'break';

            if (this.state.cycle >= scheme.cycles) {
                sessionFinished = true;
                this.state.cycle = 1;
                this.state.mode = 'work';
            }
        } else {
            this.state.mode = 'work';
            this.state.cycle++;
        }

        this._initTimeForMode();
        this._persist(); // Сохраняем новый статус (следующий режим)

        this.onComplete({
            ...this.state,
            mode: finishedMode,
            minutesEarned: minutesEarned
        });

        if (sessionFinished) {
            this._notify("Сессия завершена! Ты молодец.");
        } else if (this.state.autoStart) {
            this._notify(finishedMode === 'work' ? "Время отдыха!" : "За работу!");
            // Автостарт: запускаем заново
            this.start();
        } else {
            alert(finishedMode === 'work' ? 'Перерыв!' : 'К работе!');
        }
    }

    _notify(msg) {
        if (Notification.permission === "granted") {
            new Notification("Clean Dish", { body: msg });
        } else {
            // alert блокирует выполнение JS, лучше в конце использовать
            setTimeout(() => alert(msg), 100);
        }
    }
}

/* =========================================
   5. UI MANAGER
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
            streakCard: document.getElementById('streak-card')
        };

        // Запрос прав на уведомления
        if (Notification.permission !== "granted") Notification.requestPermission();

        // --- НОВЫЙ КОД: Тултипы для легенды ---
        const legendSquares = document.querySelectorAll('.heatmap-legend .heatmap-square');
        legendSquares.forEach(sq => {
            sq.addEventListener('mousemove', (e) => {
                const text = sq.getAttribute('data-tooltip');
                if (!text) return;

                this.els.tooltip.style.display = 'block';
                // Позиционируем над квадратиком
                this.els.tooltip.style.left = (e.clientX - 20) + 'px';
                this.els.tooltip.style.top = (e.clientY - 35) + 'px';
                this.els.tooltip.innerHTML = text;
            });

            sq.addEventListener('mouseleave', () => {
                this.els.tooltip.style.display = 'none';
            });
        });
        // ---------------------------------------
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

        // Streak render
        this.els.streakValue.textContent = `${stats.streak} дней`;
        if (stats.streak === 0) {
            this.els.streakCard.classList.add('is-broken');
            this.els.streakCard.querySelector('.streak-icon').textContent = '🧊'; // Лед
        } else {
            this.els.streakCard.classList.remove('is-broken');
            this.els.streakCard.querySelector('.streak-icon').textContent = '🔥';
        }
    }

    renderTimer(state) {
        const scheme = CONFIG.schemes[state.schemeKey];
        this.els.timerTime.textContent = Utils.formatTime(state.timeLeft);
        document.title = `${Utils.formatTime(state.timeLeft)} | Clean Dish`;
        this.els.timerStatus.textContent = state.mode === 'work' ? 'Глубокий Фокус' : 'Перезагрузка';
        this.els.cycleCount.textContent = `Цикл: ${state.cycle} / ${scheme.cycles}`;

        this.els.cycleType.textContent = state.mode.toUpperCase();
        this.els.cycleType.className = `cycle-pill ${state.mode === 'work' ? 'is-work' : 'is-break'}`;

        if (state.isRunning) {
            this.els.btnToggle.textContent = 'PAUSE';
            this.els.btnToggle.classList.add('is-paused');
        } else {
            this.els.btnToggle.textContent = 'START';
            this.els.btnToggle.classList.remove('is-paused');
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
        const grid = this.els.heatmap;
        const monthsContainer = document.getElementById('heatmap-months');

        grid.innerHTML = '';
        monthsContainer.innerHTML = '';

        const now = new Date();
        let current = new Date(startDate);

        // Сдвиг на воскресенье
        const dayOfWeek = current.getDay();
        current.setDate(current.getDate() - dayOfWeek);

        let weekIndex = 0;
        let lastMonth = -1;

        // Размер шага: ширина квадрата (11) + gap (3) = 14px
        const COL_WIDTH = 14;

        while (current <= deadline) {
            // --- Логика Месяцев ---
            if (current.getDay() === 0) {
                const currentMonth = current.getMonth();
                // Показываем метку, если месяц сменился И это не самая первая колонка (чтобы скрыть Декабрь 2025)
                if (currentMonth !== lastMonth) {
                    // Хак: скрываем метку для первой недели, если это Декабрь (индекс 11)
                    if (weekIndex > 0 || currentMonth !== 11) {
                        const monthName = current.toLocaleDateString('ru-RU', { month: 'short' });
                        const label = document.createElement('div');
                        label.className = 'month-label';
                        label.textContent = monthName.replace('.', ''); // "янв" без точки
                        label.style.left = `${weekIndex * COL_WIDTH}px`;
                        monthsContainer.appendChild(label);
                    }
                    lastMonth = currentMonth;
                }
                weekIndex++;
            }

            // --- Квадратик ---
            const square = document.createElement('div');
            square.className = 'heatmap-square';

            const dateKey = Utils.getLocalDateKey(current);
            const minutes = historyData[dateKey] || 0;
            const hours = minutes / 60;

            // --- Уровни Активности ---
            let level = 0;
            if (hours >= 6) level = 5;      // God Mode (Золотой)
            else if (hours >= 4.5) level = 4; // Очень много
            else if (hours >= 3) level = 3;   // Норма
            else if (hours >= 1.5) level = 2; // Мало
            else if (hours > 0) level = 1;    // Чуть-чуть

            square.dataset.level = level;

            if (current.toDateString() === now.toDateString()) {
                square.classList.add('is-today');
                setTimeout(() => {
                    square.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
                }, 500);
            }

            // Tooltip
            const dateStr = current.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', weekday: 'short' });
            square.onmousemove = (e) => {
                this.els.tooltip.style.display = 'block';
                let left = e.clientX + 10;
                // Защита от вылета за край экрана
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
        if (result.mode === 'work') {
            this.storage.addMinutesToToday(result.minutesEarned);
            this.refreshData();
            // Звук и уведомление уже в TimerEngine
        }
    }

    init() {
        this.updateGlobalStats();
        this.refreshData();

        // Мы убрали ручную установку схемы и автостарта отсюда, 
        // так как TimerEngine._restoreState() теперь делает это сам внутри конструктора.

        // Установка состояния чекбокса в UI на основе состояния таймера
        const checkAuto = document.getElementById('check-autostart');
        // Берем актуальное состояние прямо из движка
        checkAuto.checked = this.timer.state.autoStart;

        checkAuto.onchange = (e) => {
            const isChecked = e.target.checked;
            this.timer.toggleAutoStart(isChecked);
            // localStorage сохраняется внутри timer.toggleAutoStart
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
        const btnBackup = document.getElementById('btn-download-backup'); // Новая кнопка

        btnEdit.onclick = () => {
            modal.classList.remove('hidden');
            inputDate.value = Utils.getLocalDateKey(); // Сегодня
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

        // ЛОГИКА СКАЧИВАНИЯ
        btnBackup.onclick = () => {
            const data = this.storage.getAll();
            const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(data, null, 2));
            const downloadAnchorNode = document.createElement('a');
            downloadAnchorNode.setAttribute("href", dataStr);
            downloadAnchorNode.setAttribute("download", "cleandish_backup_" + Utils.getLocalDateKey() + ".json");
            document.body.appendChild(downloadAnchorNode); // required for firefox
            downloadAnchorNode.click();
            downloadAnchorNode.remove();
        };
    }

    refreshData() {
        const history = this.storage.getAll();
        const totalMinutes = this.storage.getTotalMinutes();

        // 1. Heatmap
        this.ui.renderHeatmap(history, CONFIG.dates.start, CONFIG.dates.deadline);

        // 2. Focus Hours
        const totalHours = (totalMinutes / 60).toFixed(1);
        document.querySelector('[data-bind="focusHours"]').textContent = Utils.formatNumber(totalHours);
    }

    refreshModeButtons() {
        this.ui.generateModeButtons(this.timer.state.schemeKey, (key) => {
            if (this.timer.state.isRunning && !confirm('Сменить режим? Прогресс будет сброшен.')) return;

            this.timer.setScheme(key);
            localStorage.setItem('cleandish_scheme', key); // <-- Сохраняем выбор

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
            streak: this.storage.getStreak() // Реальный стрик
        });
    }
}

// Start the App
document.addEventListener('DOMContentLoaded', () => {
    const app = new CleanDishApp();
});