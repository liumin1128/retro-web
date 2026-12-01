import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'umi';
import dayjs, { Dayjs } from 'dayjs';
import { useApolloClient } from '@apollo/client';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import { useFindUserInfoQuery } from '@/generated/graphql';
import ScheduleTable from '../components/ScheduleTable';
import { requestScheduleModel } from './agent/model';
import { createScheduleTools } from './agent/scheduleTools';
import useScheduleChat from './agent/useScheduleChat';
import ChatPanel from './components/ChatPanel';
import DraftEditor from './components/DraftEditor';
import SaveDialog, { SaveResult } from './components/SaveDialog';
import ScheduleToolbar from './components/ScheduleToolbar';
import { parseScheduleDate, previewSchedule } from './drafts';
import { readScheduleUsers } from './scheduleApi';
import useScheduleDrafts from './useScheduleDrafts';

export default function ScheduleAi() {
  const { search } = useLocation();
  const [date, setDate] = useState(() => {
    const initialDate = new URLSearchParams(search).get('date');
    return (
      (initialDate && parseScheduleDate(initialDate)) || dayjs().startOf('day')
    );
  });
  const activeDate = useRef(date);
  const table = useRef<HTMLDivElement>(null);
  const [reviewing, setReviewing] = useState(false);
  const client = useApolloClient();
  const { data: account } = useFindUserInfoQuery();
  const actor = account?.findUserInfo;
  const workspace = useScheduleDrafts(actor);

  const changeDate = (next: Dayjs) => {
    activeDate.current = next;
    setDate(next);
  };

  const chat = useScheduleChat(
    (messages, onText, signal) =>
      requestScheduleModel(
        messages,
        dayjs().format('YYYY-MM-DD'),
        activeDate.current.format('YYYY-MM-DD'),
        onText,
        signal,
      ),
    createScheduleTools({
      actor,
      readUsers: (signal) => readScheduleUsers(client, signal),
      getViewDate: () => activeDate.current,
      seats: workspace.seats,
      inspectDay: workspace.inspectDay,
      stage: workspace.stage,
      stageGroupWfh: workspace.stageGroupWfh,
      setViewDate: changeDate,
    }),
  );
  const busy = chat.running || workspace.saving;
  const canUseAi = !!actor?.tags?.includes('ComTech');

  useEffect(() => {
    table.current
      ?.querySelector('[data-selected-schedule-date]')
      ?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [date]);

  const confirm = async () => {
    if (busy) return;
    await workspace.save();
    setReviewing(false);
  };

  return (
    <Container maxWidth={false} sx={{ py: 2 }}>
      <ScheduleToolbar
        date={date}
        draftCount={workspace.drafts.size}
        busy={busy}
        saving={workspace.saving}
        onDateChange={changeDate}
        onReview={() => setReviewing(true)}
        onConfirm={confirm}
      />
      {workspace.report && <SaveResult report={workspace.report} />}

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: 'minmax(0, 1fr)',
            md: 'minmax(0, 1fr) minmax(310px, 28%)',
          },
          alignItems: 'start',
          gap: 2,
        }}
      >
        <Box ref={table} sx={{ minWidth: 0 }}>
          <ScheduleTable
            startDate={date.startOf('month').valueOf()}
            endDate={date.endOf('month').valueOf()}
            scroll={{ x: 2000 }}
            preview={{
              selectedDate: date,
              disabled: busy || !canUseAi,
              dayInfo: (userId, day, info) =>
                previewSchedule(workspace.drafts, userId, day, info),
              renderEditor: (cell) => (
                <DraftEditor
                  {...cell}
                  inspectDay={workspace.inspectDay}
                  stage={workspace.stage}
                />
              ),
            }}
          />
        </Box>
        <ChatPanel chat={chat} disabled={!canUseAi || workspace.saving} />
      </Box>

      <SaveDialog
        open={reviewing}
        saving={workspace.saving}
        drafts={workspace.drafts}
        onClose={() => setReviewing(false)}
        onRemove={workspace.discard}
        onConfirm={confirm}
      />
    </Container>
  );
}
