import { Dayjs } from 'dayjs';
import { history } from 'umi';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import KeyboardArrowLeftIcon from '@mui/icons-material/KeyboardArrowLeft';
import KeyboardArrowRightIcon from '@mui/icons-material/KeyboardArrowRight';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';

interface Props {
  date: Dayjs;
  draftCount: number;
  busy: boolean;
  saving: boolean;
  aiOpen: boolean;
  onDateChange: (date: Dayjs) => void;
  onToggleAi: () => void;
  onReview: () => void;
  onConfirm: () => void;
}

export default function ScheduleToolbar({
  date,
  draftCount,
  busy,
  saving,
  aiOpen,
  onDateChange,
  onToggleAi,
  onReview,
  onConfirm,
}: Props) {
  return (
    <Stack
      direction="row"
      alignItems="center"
      flexWrap="wrap"
      useFlexGap
      gap={1}
      mb={2}
    >
      <Button
        startIcon={<ArrowBackIcon />}
        onClick={() => history.push('/seatselection/schedule')}
      >
        返回排班
      </Button>
      <Stack direction="row" alignItems="center">
        <IconButton
          aria-label="上个月"
          onClick={() => onDateChange(date.subtract(1, 'month'))}
        >
          <KeyboardArrowLeftIcon />
        </IconButton>
        <LocalizationProvider dateAdapter={AdapterDayjs}>
          <DatePicker
            label="定位日期"
            value={date}
            format="YYYY-MM-DD"
            views={['year', 'month', 'day']}
            onChange={(value) => {
              if (value?.isValid()) onDateChange(value.startOf('day'));
            }}
            slotProps={{ textField: { size: 'small', sx: { width: 176 } } }}
          />
        </LocalizationProvider>
        <IconButton
          aria-label="下个月"
          onClick={() => onDateChange(date.add(1, 'month'))}
        >
          <KeyboardArrowRightIcon />
        </IconButton>
      </Stack>
      <Stack direction="row" spacing={1} sx={{ ml: 'auto' }}>
        <Button
          startIcon={<AutoAwesomeRoundedIcon />}
          aria-controls="schedule-ai-panel"
          aria-expanded={aiOpen}
          onClick={onToggleAi}
        >
          {aiOpen ? '收起 AI' : 'AI 助手'}
        </Button>
        <Button disabled={!draftCount || busy} onClick={onReview}>
          查看草稿{draftCount ? `（${draftCount}）` : ''}
        </Button>
        <Button
          variant="contained"
          disabled={!draftCount || busy}
          onClick={onConfirm}
        >
          {saving ? '保存中…' : '确认保存'}
        </Button>
      </Stack>
    </Stack>
  );
}
