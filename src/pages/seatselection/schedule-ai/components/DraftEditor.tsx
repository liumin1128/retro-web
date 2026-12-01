import { useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Autocomplete from '@mui/material/Autocomplete';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type { SeatFieldsFragment } from '@/generated/graphql';
import type { ScheduleCellEditor } from '../../components/ScheduleTable';
import StatusList from '../../components/ScheduleTable/components/StatusList';
import { getErrorMessage } from '../../utils/common';
import type { ScheduleChange } from '../drafts';
import type useScheduleDrafts from '../useScheduleDrafts';

interface Props
  extends ScheduleCellEditor,
    Pick<ReturnType<typeof useScheduleDrafts>, 'inspectDay' | 'stage'> {}

export default function DraftEditor({
  info,
  row,
  day,
  close,
  inspectDay,
  stage,
}: Props) {
  const [seats, setSeats] = useState<SeatFieldsFragment[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    inspectDay(row, day, signal)
      .then(({ availableSeats }) => {
        if (!signal.aborted) setSeats(availableSeats);
      })
      .catch((reason) => {
        if (!signal.aborted) setError(getErrorMessage(reason));
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [inspectDay, row, day]);

  async function apply(change: ScheduleChange) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await stage(row, day, change);
      close();
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack
      component="fieldset"
      disabled={busy}
      spacing={2}
      sx={{ minWidth: { sm: 320 }, border: 0, p: 0, m: 0 }}
    >
      {error && <Alert severity="error">{error}</Alert>}
      <Typography variant="subtitle2">排班状态</Typography>
      <StatusList
        value={info.status}
        onChange={(status, comment) =>
          apply({ kind: 'status', status, comment })
        }
      />
      <Autocomplete
        size="small"
        loading={loading}
        loadingText="正在查询空闲座位"
        noOptionsText="没有可选座位"
        options={seats}
        getOptionLabel={(seat) => seat.id}
        isOptionEqualToValue={(option, value) => option._id === value._id}
        onChange={(_, seat) => {
          if (seat) apply({ kind: 'seat', seat });
        }}
        disabled={busy}
        disableClearable
        renderInput={(params) => (
          <TextField
            {...params}
            label="选择座位"
            helperText={info.seat && `当前 ${info.seat.id} 号座位`}
          />
        )}
      />
    </Stack>
  );
}
