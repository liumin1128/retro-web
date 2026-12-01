import { useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client';
import dayjs, { Dayjs } from 'dayjs';
import {
  FindSchedulesDocument,
  FindUserToSeatsDocument,
  useFindSeatsQuery,
} from '@/generated/graphql';
import type { UserFieldsFragment } from '@/generated/graphql';
import { getErrorMessage, isDefined } from '../utils/common';
import {
  applyScheduleChange,
  canEditSchedule,
  draftKey,
  getSeatRestriction,
  orderDraftsForSave,
  previewSchedule,
  previewSeatOwners,
  sameSchedule,
} from './drafts';
import type { ScheduleChange, ScheduleDrafts } from './drafts';
import {
  readScheduleDay,
  readScheduleSnapshots,
  saveScheduleDraft,
} from './scheduleApi';

export interface SaveReport {
  saved: number;
  failures: { key: string; text: string }[];
  refreshFailed: boolean;
}

export default function useScheduleDrafts(actor?: UserFieldsFragment | null) {
  const client = useApolloClient();
  const [drafts, setDrafts] = useState<ScheduleDrafts>(() => new Map());
  const currentDrafts = useRef(drafts);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [report, setReport] = useState<SaveReport>();
  const { data: seatData } = useFindSeatsQuery();
  const seats = (seatData?.findSeats ?? []).filter(isDefined);

  function replaceDrafts(next: ScheduleDrafts) {
    currentDrafts.current = next;
    setDrafts(next);
  }

  async function inspectDay(
    user: UserFieldsFragment,
    day: Dayjs,
    signal?: AbortSignal,
  ) {
    const { info, reservations } = await readScheduleDay(
      client,
      user._id,
      day,
      signal,
    );
    const activeDrafts = currentDrafts.current;
    const owners = previewSeatOwners(reservations, activeDrafts, day);
    const today = dayjs();
    const availableSeats =
      actor && canEditSchedule(actor, user, day, today)
        ? seats.filter(
            (seat) =>
              !getSeatRestriction(actor, user, seat, day, today, owners),
          )
        : [];
    return {
      info: previewSchedule(activeDrafts, user._id, day, info),
      availableSeats,
    };
  }

  async function stage(
    user: UserFieldsFragment,
    day: Dayjs,
    change: ScheduleChange,
    signal?: AbortSignal,
  ) {
    const today = dayjs();
    if (!actor || !canEditSchedule(actor, user, day, today)) {
      throw new Error('没有权限编辑该用户这一天的排班');
    }
    if (savingRef.current) throw new Error('排班正在保存');

    const { info, reservations } = await readScheduleDay(
      client,
      user._id,
      day,
      signal,
    );
    signal?.throwIfAborted();
    if (savingRef.current) throw new Error('排班正在保存');

    const target = applyScheduleChange(info, change);
    const changed = !sameSchedule(info, target);
    const next = new Map(currentDrafts.current);
    const key = draftKey(user._id, day);
    if (change.kind === 'seat') {
      const owners = previewSeatOwners(reservations, next, day);
      const restriction = getSeatRestriction(
        actor,
        user,
        change.seat,
        day,
        today,
        owners,
      );
      if (restriction) throw new Error(restriction);
    }

    next.delete(key);
    if (changed) next.set(key, { user, day, before: info, change });
    replaceDrafts(next);
    setReport(undefined);
    return { changed, info: target };
  }

  async function stageGroupWfh(
    users: UserFieldsFragment[],
    days: Dayjs[],
    signal: AbortSignal,
  ) {
    if (!users.length || !days.length) return 0;
    const today = dayjs();
    if (
      !actor ||
      users.some((user) =>
        days.some((day) => !canEditSchedule(actor, user, day, today)),
      )
    ) {
      throw new Error(
        '这批排班包含无权编辑的用户或日期。普通用户只能修改本人未来的排班。',
      );
    }
    if (savingRef.current) throw new Error('排班正在保存');

    const snapshots = await readScheduleSnapshots(
      client,
      users.map((user) => user._id),
      days[0],
      days[days.length - 1],
      signal,
    );
    signal.throwIfAborted();
    if (savingRef.current) throw new Error('排班正在保存');

    const change: ScheduleChange = { kind: 'status', status: 'WFH' };
    const next = new Map(currentDrafts.current);
    let pendingCells = 0;
    days.forEach((day) => {
      users.forEach((user) => {
        const key = draftKey(user._id, day);
        const before = snapshots.get(key) ?? {};
        if (sameSchedule(before, applyScheduleChange(before, change))) {
          next.delete(key);
        } else {
          next.set(key, { user, day, before, change });
          pendingCells += 1;
        }
      });
    });
    replaceDrafts(next);
    setReport(undefined);
    return pendingCells;
  }

  function discard(key: string) {
    if (savingRef.current) return;
    const next = new Map(currentDrafts.current);
    next.delete(key);
    replaceDrafts(next);
  }

  async function save() {
    if (savingRef.current || currentDrafts.current.size === 0) return;
    savingRef.current = true;
    setSaving(true);
    setReport(undefined);

    const remaining = new Map(currentDrafts.current);
    const failures: SaveReport['failures'] = [];
    let saved = 0;
    let refreshFailed = false;
    const changes = orderDraftsForSave(remaining);

    try {
      for (let index = 0; index < changes.length; index += 1) {
        const [key, draft] = changes[index];
        try {
          // eslint-disable-next-line no-await-in-loop
          await saveScheduleDraft(client, draft);
          remaining.delete(key);
          saved += 1;
        } catch (error) {
          failures.push({
            key,
            text: `${
              draft.user.nickname || draft.user.username || draft.user._id
            } ${draft.day.format('YYYY-MM-DD')} · ${getErrorMessage(error)}`,
          });
        }
      }

      try {
        await client.refetchQueries({
          include: [FindSchedulesDocument, FindUserToSeatsDocument],
        });
      } catch {
        refreshFailed = true;
      }
      replaceDrafts(remaining);
      setReport({ saved, failures, refreshFailed });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return {
    drafts,
    seats,
    inspectDay,
    stage,
    stageGroupWfh,
    discard,
    save,
    saving,
    report,
  };
}
