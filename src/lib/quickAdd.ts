import { formatDateOnly } from './date';
import { addDays } from './quickDates';
import type { Priority, Repeat } from './tasks';

export interface QuickAddResult {
  title: string;
  dueDate: string | null;
  dueTime: string | null;
  priority: Priority | null;
  repeat: Repeat | null;
  /** The column named by a trailing `#name`, matched against the ones that exist. */
  sectionId: number | null;
}

interface SectionOption {
  id: number;
  name: string;
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
// "sat" and "sun" are left out: both are ordinary words ("sun cream") more often than days.
const WEEKDAY_PATTERN =
  'sunday|monday|tuesday|wednesday|thursday|friday|saturday|mon|tues?|wed|thu(?:rs?)?|fri';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_PATTERN =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';

const PRIORITY_BY_LEVEL: Record<string, Priority | null> = { '1': 'high', '2': 'medium', '3': 'low', '4': null };

function nextWeekday(name: string, now: Date): Date {
  const target = WEEKDAYS.findIndex((day) => day.startsWith(name.slice(0, 3).toLowerCase()));
  // Always ahead: "monday" typed on a Monday means the next one, since today has its own word.
  return addDays(now, (target - now.getDay() + 7) % 7 || 7);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Reads "call mom tomorrow 5pm p1 #Home" the way Todoist's quick add does:
 * whatever is recognised is lifted out, and the rest is the title. Each kind of
 * detail is taken once, so a second date in the text stays as words.
 */
export function parseQuickAdd(input: string, sections: SectionOption[] = [], now: Date = new Date()): QuickAddResult {
  let text = ` ${input} `;

  /** Matches a whole word or phrase and cuts it out of the text. */
  function take(pattern: string): RegExpMatchArray | null {
    const match = text.match(new RegExp(`(?<=\\s)(?:${pattern})(?=[\\s,.!]*\\s)`, 'i'));
    if (!match) return null;
    text = `${text.slice(0, match.index)} ${text.slice(match.index! + match[0].length)}`;
    return match;
  }

  let sectionId: number | null = null;
  // Longest name first, so "#Home Work" isn't claimed by a column called "Home".
  for (const section of [...sections].sort((a, b) => b.name.length - a.name.length)) {
    if (take(`#${escapeRegExp(section.name)}`) || take(`#${escapeRegExp(section.name.replace(/\s+/g, ''))}`)) {
      sectionId = section.id;
      break;
    }
  }

  const priorityMatch = take('p([1-4])');
  const priority = priorityMatch ? PRIORITY_BY_LEVEL[priorityMatch[1]] : null;

  let repeat: Repeat | null = null;
  let date: Date | null = null;
  let match: RegExpMatchArray | null;

  if ((match = take(`every (${WEEKDAY_PATTERN}|saturday|sunday|sat|sun)`))) {
    repeat = 'week';
    const today = WEEKDAYS[now.getDay()].startsWith(match[1].slice(0, 3).toLowerCase());
    date = today ? addDays(now, 0) : nextWeekday(match[1], now);
  } else if ((match = take('every (day|weekday|week|month|year)|daily'))) {
    repeat = (match[1]?.toLowerCase() as Repeat | undefined) ?? 'day';
  }

  if (!date) {
    const beforeDate = text;
    if (take('today|tod')) date = addDays(now, 0);
    else if (take('tomorrow|tmrw?|tmr')) date = addDays(now, 1);
    else if (take('next week')) date = nextWeekday('monday', now);
    else if (take('this weekend')) date = now.getDay() === 6 ? addDays(now, 0) : nextWeekday('saturday', now);
    else if ((match = take('in (\\d{1,3}) (day|week)s?'))) {
      date = addDays(now, Number(match[1]) * (match[2].toLowerCase() === 'week' ? 7 : 1));
    } else if ((match = take(`(?:on |next )?(${WEEKDAY_PATTERN})`))) {
      date = nextWeekday(match[1], now);
    } else if ((match = take(`(?:on )?(${MONTH_PATTERN}) (\\d{1,2})(?:st|nd|rd|th)?`))) {
      const month = MONTHS.indexOf(match[1].slice(0, 3).toLowerCase());
      const day = Number(match[2]);
      const candidate = new Date(now.getFullYear(), month, day);
      if (candidate < addDays(now, 0)) candidate.setFullYear(now.getFullYear() + 1);
      // "feb 31" would silently roll into March; put the words back instead.
      if (candidate.getMonth() === month && candidate.getDate() === day) date = candidate;
      else text = beforeDate;
    }
  }

  let dueTime: string | null = null;
  if ((match = take('(?:at )?(1[0-2]|0?[1-9])(?::([0-5]\\d))? ?(am|pm)'))) {
    const hours = (Number(match[1]) % 12) + (match[3].toLowerCase() === 'pm' ? 12 : 0);
    dueTime = `${String(hours).padStart(2, '0')}:${match[2] ?? '00'}`;
  } else if ((match = take('(?:at )?([01]?\\d|2[0-3]):([0-5]\\d)'))) {
    dueTime = `${match[1].padStart(2, '0')}:${match[2]}`;
  }

  if (!date && (dueTime || repeat)) {
    const nowTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    // A bare "8am" typed in the afternoon means tomorrow morning.
    date = addDays(now, dueTime && dueTime <= nowTime ? 1 : 0);
    if (repeat === 'weekday') while (date.getDay() === 0 || date.getDay() === 6) date = addDays(date, 1);
  }

  return {
    title: text.replace(/\s+/g, ' ').trim(),
    dueDate: date ? formatDateOnly(date) : null,
    dueTime,
    priority,
    repeat,
    sectionId,
  };
}
