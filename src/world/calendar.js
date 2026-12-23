export const DAY_MS = 60_000;
export const DAYS_PER_YEAR = 365;

export function calendarAt(epoch, now) {
  const time = Math.max(0, (now - epoch) / DAY_MS);
  const day = Math.floor(time);
  const minute = Math.floor((time - day) * 1440);
  const clock = [Math.floor(minute / 60), minute % 60]
    .map((number) => String(number).padStart(2, '0')).join(':');
  return { day, year: Math.floor(day / DAYS_PER_YEAR), dayOfYear: day % DAYS_PER_YEAR + 1, clock };
}

export function estimateCityTime(snapshot, clock = performance.now()) {
  return Math.min(snapshot.now + Math.max(0, clock - snapshot.receivedAt), snapshot.epoch + (snapshot.day + 1) * DAY_MS - 1);
}

const months = [
  ['января', 31], ['февраля', 28], ['марта', 31], ['апреля', 30],
  ['мая', 31], ['июня', 30], ['июля', 31], ['августа', 31],
  ['сентября', 30], ['октября', 31], ['ноября', 30], ['декабря', 31]
];

export function formatCityDate(day) {
  const yearNumber = Math.floor(day / DAYS_PER_YEAR);
  const year = (yearNumber<0 ? '−' : '')+String(Math.abs(yearNumber)).padStart(4, '0');
  let date = ((day % DAYS_PER_YEAR) + DAYS_PER_YEAR) % DAYS_PER_YEAR + 1;
  for (const [month, length] of months) {
    if (date <= length) return `${date} ${month} ${year} года`;
    date -= length;
  }
}
