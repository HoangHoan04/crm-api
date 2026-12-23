import { BaseEnum } from './base.enum';

export function getDayOfWeekKey(date: Date): keyof typeof BaseEnum.DAY_OF_WEEK {
  const dayIndex = date.getDay();
  const keys: (keyof typeof BaseEnum.DAY_OF_WEEK)[] = [
    'SUNDAY',
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
    'SATURDAY',
  ];
  return keys[dayIndex];
}

export const dayMap: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

export type DayOfWeekEnumKey = keyof typeof BaseEnum.DAY_OF_WEEK;
export type DayOfWeekEnumValue = (typeof BaseEnum.DAY_OF_WEEK)[DayOfWeekEnumKey];
