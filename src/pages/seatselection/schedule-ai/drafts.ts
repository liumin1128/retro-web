import dayjs, { Dayjs } from 'dayjs';
import type {
  SeatFieldsFragment,
  UserFieldsFragment,
  UserToSeatFieldsFragment,
} from '@/generated/graphql';
import { canSelectSeatByTags, isSeatSelectionOpen } from '../utils/seatRules';
import type { Info } from '../components/ScheduleTable/types';

export type ScheduleChange =
  | { kind: 'status'; status: string; comment?: string }
  | { kind: 'seat'; seat: SeatFieldsFragment };

export interface ScheduleDraft {
  user: UserFieldsFragment;
  day: Dayjs;
  before: Info;
  change: ScheduleChange;
}

export type ScheduleDrafts = ReadonlyMap<string, ScheduleDraft>;

export function parseScheduleDate(value: string): Dayjs | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = dayjs(value);
  return date.format('YYYY-MM-DD') === value ? date.startOf('day') : undefined;
}

export function draftKey(userId: string, day: Dayjs) {
  return `${userId}:${day.format('YYYY-MM-DD')}`;
}

export function orderDraftsForSave(drafts: ScheduleDrafts) {
  const seatOwners = new Map<string, string>();
  drafts.forEach(({ before, day }, key) => {
    if (before.seat) seatOwners.set(draftKey(before.seat._id, day), key);
  });

  const remaining = new Map(drafts);
  const ordered: [string, ScheduleDraft][] = [];

  function add(key: string) {
    const draft = remaining.get(key);
    if (!draft) return;
    remaining.delete(key);

    if (draft.change.kind === 'seat') {
      const owner = seatOwners.get(draftKey(draft.change.seat._id, draft.day));
      if (owner) add(owner);
    }
    ordered.push([key, draft]);
  }

  // Apply a draft that frees a seat before any draft that depends on it.
  drafts.forEach((_, key) => add(key));
  return ordered;
}

export function applyScheduleChange(
  before: Info,
  change: ScheduleChange,
): Info {
  if (change.kind === 'seat') {
    if (before.seat?._id === change.seat._id) return before;
    return { ...before, status: 'Office', seat: change.seat };
  }

  return {
    ...before,
    status: change.status,
    comment: change.comment ?? before.comment,
    seat: undefined,
  };
}

export function sameSchedule(a: Info, b: Info): boolean {
  return (
    a.status === b.status &&
    a.comment === b.comment &&
    a.seat?._id === b.seat?._id
  );
}

export function previewSchedule(
  drafts: ScheduleDrafts,
  userId: string,
  day: Dayjs,
  info: Info,
): Info {
  if (!drafts.size) return info;
  const draft = drafts.get(draftKey(userId, day));
  return draft
    ? { ...applyScheduleChange(info, draft.change), pending: true }
    : info;
}

export function previewSeatOwners(
  reservations: UserToSeatFieldsFragment[],
  drafts: ScheduleDrafts,
  day: Dayjs,
) {
  const owners = new Map<string, string | null>();
  reservations.forEach(({ seat, user }) => {
    if (seat && (!user || !drafts.has(draftKey(user._id, day)))) {
      owners.set(seat._id, user?._id ?? null);
    }
  });
  drafts.forEach((draft) => {
    if (draft.day.isSame(day, 'day') && draft.change.kind === 'seat') {
      owners.set(draft.change.seat._id, draft.user._id);
    }
  });
  return owners;
}

export function canEditSchedule(
  actor: UserFieldsFragment,
  user: UserFieldsFragment,
  day: Dayjs,
  today: Dayjs,
) {
  return (
    !!actor.tags?.includes('ComTech') &&
    (actor.tags.includes('SeatSelectionAdmin') ||
      (actor._id === user._id && day.isAfter(today, 'day')))
  );
}

export function getSeatRestriction(
  actor: UserFieldsFragment,
  user: UserFieldsFragment,
  seat: SeatFieldsFragment,
  day: Dayjs,
  today: Dayjs,
  owners: ReadonlyMap<string, string | null>,
) {
  if (owners.has(seat._id) && owners.get(seat._id) !== user._id) {
    return `${seat.id} 号座位已被占用`;
  }
  if (actor.tags?.includes('SeatSelectionAdmin')) return undefined;
  if (seat.disabled) return `${seat.id} 号座位已停用`;
  if (!canSelectSeatByTags(user, seat)) return '用户不符合该座位的分组要求';
  if (!isSeatSelectionOpen(day, today)) return '该日期尚未开放选座';
  return undefined;
}
