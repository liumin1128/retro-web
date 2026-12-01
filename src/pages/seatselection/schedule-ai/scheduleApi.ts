import type { ApolloClient } from '@apollo/client';
import dayjs, { Dayjs } from 'dayjs';
import {
  CreateScheduleDocument,
  FindSchedulesDocument,
  FindUserToSeatsDocument,
  FindUsersDocument,
  ToggleUserToSeatDocument,
} from '@/generated/graphql';
import type {
  CreateScheduleMutation,
  CreateScheduleMutationVariables,
  FindSchedulesQuery,
  FindSchedulesQueryVariables,
  FindUserToSeatsQuery,
  FindUserToSeatsQueryVariables,
  FindUsersQuery,
  FindUsersQueryVariables,
  ToggleUserToSeatMutation,
  ToggleUserToSeatMutationVariables,
} from '@/generated/graphql';
import { isDefined } from '../utils/common';
import { applyScheduleChange, draftKey, sameSchedule } from './drafts';
import type { ScheduleDraft } from './drafts';
import type { Info } from '../components/ScheduleTable/types';

function queryContext(signal?: AbortSignal) {
  return signal ? { fetchOptions: { signal }, retry: false } : undefined;
}

export async function readScheduleUsers(
  client: ApolloClient<object>,
  signal: AbortSignal,
) {
  const { data } = await client.query<FindUsersQuery, FindUsersQueryVariables>({
    query: FindUsersDocument,
    variables: {
      requiredTags: ['ComTech'],
      sortKey: 'index',
      sortOrder: 1,
      limit: 1000,
    },
    context: queryContext(signal),
  });
  signal.throwIfAborted();
  if (!data.findUsers) throw new Error('排班用户列表加载失败');
  return data.findUsers.filter(isDefined);
}

async function readScheduleRecords(
  client: ApolloClient<object>,
  scheduleVariables: FindSchedulesQueryVariables,
  reservationVariables: FindUserToSeatsQueryVariables,
  signal?: AbortSignal,
) {
  const context = queryContext(signal);
  const [scheduleResult, reservationResult] = await Promise.all([
    client.query<FindSchedulesQuery, FindSchedulesQueryVariables>({
      query: FindSchedulesDocument,
      variables: scheduleVariables,
      fetchPolicy: 'network-only',
      context,
    }),
    client.query<FindUserToSeatsQuery, FindUserToSeatsQueryVariables>({
      query: FindUserToSeatsDocument,
      variables: reservationVariables,
      fetchPolicy: 'network-only',
      context,
    }),
  ]);
  signal?.throwIfAborted();
  return {
    schedules: (scheduleResult.data.findSchedules ?? []).filter(isDefined),
    reservations: (reservationResult.data.findUserToSeats ?? []).filter(
      isDefined,
    ),
  };
}

export async function readScheduleSnapshots(
  client: ApolloClient<object>,
  users: string[],
  start: Dayjs,
  end: Dayjs,
  signal: AbortSignal,
) {
  const variables = {
    startDate: start.valueOf(),
    endDate: end.endOf('day').valueOf(),
    users,
  };
  const { schedules, reservations } = await readScheduleRecords(
    client,
    variables,
    variables,
    signal,
  );
  const snapshots = new Map<string, Info>();

  schedules.forEach(({ user, date, status, comment }) => {
    if (!user || date == null) return;
    const key = draftKey(user._id, dayjs(date));
    if (!snapshots.has(key)) {
      snapshots.set(key, {
        status: status ?? undefined,
        comment: comment ?? undefined,
      });
    }
  });
  reservations.forEach(({ user, date, seat }) => {
    if (!user || date == null || !seat) return;
    const key = draftKey(user._id, dayjs(date));
    const info = snapshots.get(key);
    if (!info?.seat) snapshots.set(key, { ...info, seat });
  });
  return snapshots;
}

export async function readScheduleDay(
  client: ApolloClient<object>,
  user: string,
  day: Dayjs,
  signal?: AbortSignal,
) {
  const range = {
    startDate: day.valueOf(),
    endDate: day.endOf('day').valueOf(),
  };
  const records = await readScheduleRecords(
    client,
    { ...range, user },
    range,
    signal,
  );

  const isInDay = (date?: number | null) =>
    date != null && date >= range.startDate && date <= range.endDate;
  const schedule = records.schedules.find(
    (entry) => entry.user?._id === user && isInDay(entry.date),
  );
  const reservations = records.reservations.filter((entry) =>
    isInDay(entry.date),
  );
  const reservation = reservations.find((entry) => entry.user?._id === user);
  const info: Info = {
    status: schedule?.status ?? undefined,
    comment: schedule?.comment ?? undefined,
    seat: reservation?.seat ?? undefined,
  };

  return {
    info,
    reservations,
    date: reservation?.date ?? schedule?.date ?? range.startDate,
  };
}

export async function saveScheduleDraft(
  client: ApolloClient<object>,
  draft: ScheduleDraft,
) {
  const user = draft.user._id;
  const { info, reservations, date } = await readScheduleDay(
    client,
    user,
    draft.day,
  );
  const { change, before } = draft;
  if (sameSchedule(info, applyScheduleChange(info, change))) return;
  if (!sameSchedule(info, before)) {
    throw new Error('该日排班已更新，请重新编辑后保存');
  }

  // Retrying a toggle after a lost response can undo a successful reservation.
  const context = { retry: false };
  if (change.kind === 'status') {
    const result = await client.mutate<
      CreateScheduleMutation,
      CreateScheduleMutationVariables
    >({
      mutation: CreateScheduleDocument,
      variables: { user, date, status: change.status, comment: change.comment },
      context,
    });
    if (!result.data?.createSchedule) throw new Error('保存排班状态失败');
    return;
  }

  const seat = change.seat._id;
  if (
    reservations.some(
      (entry) => entry.seat?._id === seat && entry.user?._id !== user,
    )
  ) {
    throw new Error(`${change.seat.id} 号座位已被占用`);
  }
  const result = await client.mutate<
    ToggleUserToSeatMutation,
    ToggleUserToSeatMutationVariables
  >({
    mutation: ToggleUserToSeatDocument,
    variables: { user, date, seat },
    context,
  });
  if (!result.data?.toggleUserToSeat) throw new Error('保存选座失败');
}
