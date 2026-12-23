import dayjs from 'dayjs';
import 'dayjs/locale/en';
import 'dayjs/locale/vi';
import { dayMap } from '~/common/enums/day-of-week.enum';

export const formatName = (name: string): string => {
  if (!name) return '';

  const trimmedName = name.trim().replace(/\s+/g, ' ');

  const formattedName = trimmedName
    .split(' ')
    .map(word => {
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');

  return formattedName;
};

export function getDatesByWeekdays(start: Date, end: Date, weekdays: string[]): Date[] {
  const result: Date[] = [];

  const targetDays = weekdays.map(d => dayMap[d.toLowerCase()]);

  const current = new Date(start);

  while (current <= end) {
    if (targetDays.includes(current.getDay())) {
      result.push(new Date(current));
    }

    current.setDate(current.getDate() + 1);
  }

  return result;
}

export function getWeekdayLabel(date: Date, locale: 'vi' | 'en' = 'vi'): string {
  if (!date) return '';

  if (locale === 'en') {
    return dayjs(date).locale('en').format('dddd');
  }

  const day = date.getDay();
  if (day === 0) {
    return 'Chủ Nhật';
  }

  return `Thứ ${day + 1}`;
}
