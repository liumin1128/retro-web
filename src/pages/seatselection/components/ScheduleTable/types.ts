import type { Dayjs } from 'dayjs';
import { SeatFieldsFragment, UserFieldsFragment } from '@/generated/graphql';

export interface Info {
  status?: string;
  seat?: SeatFieldsFragment;
  workingDay?: boolean;
  comment?: string;
  pending?: boolean;
}

export type PreviewDay = (userId: string, day: Dayjs, info: Info) => Info;

export interface RowItem extends UserFieldsFragment {
  isMe?: boolean;
  wfhDays: number;
  alDays: number;
  comment?: string;
  [key: string]: unknown;
}
