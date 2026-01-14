//#region Константы
const DEADLINE = new Date('2026-04-26T00:00:00');
const MS_PER_SECOND = 1000;
const MS_PER_HOUR = MS_PER_SECOND * 60 * 60;
const MS_PER_DAY = MS_PER_HOUR * 24;
const MS_PER_POMODORO = MS_PER_SECOND * 60 * 30;
//#endregion

const PINNED_HOURS_PER_DAY = 10 + 3 + 3; 
const MS_PINNED_PER_DAY = PINNED_HOURS_PER_DAY * MS_PER_HOUR;

const timeNodes = {
    days: document.getElementById('days'),
    hours: document.getElementById('hours'),
    pomodoros: document.getElementById('pomodoros'),
    seconds: document.getElementById('temporarySeconds')
};

//#region Логика
function updateTimer() {
    const now = new Date();
    const diff = DEADLINE - now;

    if (diff <= 0) {
        document.querySelector('.dish-timer').innerHTML = "<h1>Время действовать!</h1>";
        clearInterval(timerInterval);
        return;
    }

    const calendarDaysRemaining = Math.floor(diff / MS_PER_DAY);
    const totalDaysFractional = diff / MS_PER_DAY;
    const wasteMs = totalDaysFractional * MS_PINNED_PER_DAY;
    const lifeTimeMs = Math.max(0, diff - wasteMs);


    timeNodes.days.textContent = calendarDaysRemaining;
    timeNodes.hours.textContent = Math.floor(lifeTimeMs / MS_PER_HOUR);
    timeNodes.pomodoros.textContent = Math.floor(lifeTimeMs / MS_PER_POMODORO);
    //замедленные секунды, то есть количество секунд которые у меня есть на работы
    //их нельзя уменьшить до эффективных, ведь тогда они закончаться раньше, чем настанет дедлайн
    timeNodes.seconds.textContent = Math.floor(lifeTimeMs / MS_PER_SECOND);
}
//#endregion

const timerInterval = setInterval(updateTimer, 1000);
updateTimer();