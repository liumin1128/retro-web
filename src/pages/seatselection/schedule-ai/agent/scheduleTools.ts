import type { Dayjs } from 'dayjs';
import type { UserFieldsFragment } from '@/generated/graphql';
import { parseScheduleDate } from '../drafts';
import type { ScheduleChange } from '../drafts';
import type useScheduleDrafts from '../useScheduleDrafts';
import { getHolidayName } from '../../utils/holidays';
import type { ToolExecutor } from './types';

export const toolNames = new Map([
  ['set_view_date', '定位日期'],
  ['find_users', '查找用户'],
  ['find_users_by_tag', '按标签查找用户'],
  ['get_user_day', '查询排班与空闲座位'],
  ['stage_wfh', '暂存 WFH'],
  ['stage_seat', '暂存选座'],
  ['stage_wfh_by_tag', '按标签批量暂存 WFH（自动跳过节假日）'],
]);

interface ToolContext
  extends Pick<
    ReturnType<typeof useScheduleDrafts>,
    'seats' | 'stage' | 'stageGroupWfh' | 'inspectDay'
  > {
  actor?: UserFieldsFragment | null;
  readUsers: (signal: AbortSignal) => Promise<UserFieldsFragment[]>;
  getViewDate: () => Dayjs;
  setViewDate: (date: Dayjs) => void;
}

const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

function requiredText(args: Record<string, unknown>, key: string): string {
  const value = args[key];
  if (typeof value !== 'string' || !value.trim())
    throw new Error(`缺少有效的 ${key} 参数`);
  return value.trim();
}

function isSelf(query: string) {
  return ['me', '我', '本人', '自己'].includes(query);
}

function findExactUsers(users: UserFieldsFragment[], query: string) {
  const id = users.find((user) => user._id === query);
  if (id) return [id];
  return users.filter(
    (user) =>
      user.nickname?.toLowerCase() === query ||
      user.username?.toLowerCase() === query,
  );
}

function describeUser(user: UserFieldsFragment) {
  return { id: user._id, name: user.nickname || user.username || user._id };
}

function usersWithTag(users: UserFieldsFragment[], tag: string) {
  const value = tag.toLowerCase();
  return users.filter((user) =>
    user.tags?.some((userTag) => userTag?.toLowerCase() === value),
  );
}

function datesForWeekday(month: Dayjs, weekday: number) {
  const first = month.startOf('month');
  const offset = (weekday - first.day() + WEEKDAYS.length) % WEEKDAYS.length;
  const dates: Dayjs[] = [];
  for (
    let day = first.add(offset, 'day');
    day.isSame(first, 'month');
    day = day.add(1, 'week')
  ) {
    dates.push(day);
  }
  return dates;
}

function expandViewDate(value: string) {
  if (/^\d{4}$/.test(value)) return `${value}-01-01`;
  if (/^\d{4}-\d{2}$/.test(value)) return `${value}-01`;
  return value;
}

export function createScheduleTools(context: ToolContext): ToolExecutor {
  const {
    actor,
    readUsers,
    getViewDate,
    setViewDate,
    inspectDay,
    seats,
    stage,
    stageGroupWfh,
  } = context;

  return async (name, args, signal) => {
    signal.throwIfAborted();
    if (name === 'set_view_date') {
      const date = parseScheduleDate(
        expandViewDate(requiredText(args, 'date')),
      );
      if (!date)
        throw new Error('日期无效，请使用 YYYY、YYYY-MM 或 YYYY-MM-DD');
      setViewDate(date);
      return { date: date.format('YYYY-MM-DD') };
    }

    if (name === 'find_users') {
      const query = requiredText(args, 'query').toLowerCase();
      if (isSelf(query)) return { users: actor ? [describeUser(actor)] : [] };
      const users = await readUsers(signal);
      const exact = findExactUsers(users, query);
      const matches = exact.length
        ? exact
        : users.filter(
            (user) =>
              user.nickname?.toLowerCase().includes(query) ||
              user.username?.toLowerCase().includes(query),
          );
      return {
        users: matches.slice(0, 12).map(describeUser),
        total: matches.length,
      };
    }

    if (name === 'find_users_by_tag' || name === 'stage_wfh_by_tag') {
      const tag = requiredText(args, 'tag');
      const matches = usersWithTag(await readUsers(signal), tag);
      if (name === 'find_users_by_tag') {
        return {
          tag,
          total: matches.length,
          users: matches.slice(0, 12).map(describeUser),
        };
      }
      if (!matches.length) throw new Error(`找不到带有 ${tag} 标签的排班用户`);

      const weekday = WEEKDAYS.indexOf(
        requiredText(args, 'weekday').toLowerCase(),
      );
      if (weekday === -1)
        throw new Error('请使用完整的英文星期名称，例如 monday');
      const month =
        args.month === undefined
          ? getViewDate().startOf('month')
          : parseScheduleDate(`${requiredText(args, 'month')}-01`);
      if (!month) throw new Error('月份无效，请使用 YYYY-MM');

      const scheduledDays = datesForWeekday(month, weekday);
      const skippedHolidays = scheduledDays.flatMap((date) => {
        const holiday = getHolidayName(date);
        return holiday
          ? [{ date: date.format('YYYY-MM-DD'), name: holiday }]
          : [];
      });
      const days = scheduledDays.filter((date) => !getHolidayName(date));
      if (!days.length) {
        return {
          tag,
          month: month.format('YYYY-MM'),
          dates: [],
          skippedHolidays,
          matchedUsers: matches.length,
          pendingCells: 0,
          alreadyWfh: 0,
        };
      }

      const pendingCells = await stageGroupWfh(matches, days, signal);
      signal.throwIfAborted();
      setViewDate(days[0]);
      return {
        tag,
        month: month.format('YYYY-MM'),
        dates: days.map((date) => date.format('YYYY-MM-DD')),
        matchedUsers: matches.length,
        pendingCells,
        alreadyWfh: matches.length * days.length - pendingCells,
        skippedHolidays,
      };
    }

    if (
      name !== 'get_user_day' &&
      name !== 'stage_wfh' &&
      name !== 'stage_seat'
    ) {
      throw new Error('排班工具不支持此操作');
    }

    const query = requiredText(args, 'user').toLowerCase();
    const self = actor ? [actor] : [];
    const matches = isSelf(query)
      ? self
      : findExactUsers(await readUsers(signal), query);
    if (matches.length > 1) throw new Error('找到多个同名用户，请确认具体用户');
    const [user] = matches;
    if (!user) throw new Error('找不到该用户，请使用 find_users 确认');

    const date = requiredText(args, 'date');
    const day = parseScheduleDate(date);
    if (!day) throw new Error('日期无效，请使用 YYYY-MM-DD');
    const target = { user: describeUser(user), date };
    const holiday = getHolidayName(day) ?? null;

    if (name === 'get_user_day') {
      const { info, availableSeats } = await inspectDay(user, day, signal);
      return {
        ...target,
        holiday,
        status: info.status ?? null,
        seat: info.seat?.id ?? null,
        pending: !!info.pending,
        availableSeats: availableSeats.map((seat) => seat.id),
      };
    }

    if (holiday) {
      throw new Error(
        `${date} 是${holiday}法定节假日，已跳过。请不要在法定节假日安排 WFH 或选座。`,
      );
    }

    let change: ScheduleChange = { kind: 'status', status: 'WFH' };
    if (name === 'stage_seat') {
      const seatNumber = requiredText(args, 'seat');
      const seat = seats.find((option) => option.id === seatNumber);
      if (!seat) throw new Error(`找不到 ${seatNumber} 号座位`);
      change = { kind: 'seat', seat };
    }

    const { changed, info } = await stage(user, day, change, signal);
    signal.throwIfAborted();
    setViewDate(day);
    return {
      ...target,
      status: info.status ?? null,
      seat: info.seat?.id ?? null,
      pending: changed,
    };
  };
}
