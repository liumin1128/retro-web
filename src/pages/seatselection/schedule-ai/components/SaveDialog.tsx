import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { Info } from '../../components/ScheduleTable/types';
import { applyScheduleChange } from '../drafts';
import type { ScheduleDrafts } from '../drafts';
import type { SaveReport } from '../useScheduleDrafts';

interface Props {
  open: boolean;
  saving: boolean;
  drafts: ScheduleDrafts;
  onClose: () => void;
  onRemove: (key: string) => void;
  onConfirm: () => void;
}

function describe(info: Info) {
  const value = info.seat ? `${info.seat.id} 号座位` : info.status || '未设置';
  return info.comment ? `${value}（${info.comment}）` : value;
}

export default function SaveDialog({
  open,
  saving,
  drafts,
  onClose,
  onRemove,
  onConfirm,
}: Props) {
  return (
    <Dialog
      open={open}
      onClose={saving ? undefined : onClose}
      fullWidth
      maxWidth="sm"
    >
      <DialogTitle>排班草稿</DialogTitle>
      <DialogContent dividers>
        {drafts.size === 0 ? (
          <Typography variant="body2">没有待保存的改动。</Typography>
        ) : (
          <List disablePadding>
            {[...drafts].map(([key, draft]) => (
              <ListItem
                key={key}
                disableGutters
                divider
                secondaryAction={
                  <Button
                    size="small"
                    disabled={saving}
                    onClick={() => onRemove(key)}
                  >
                    移除
                  </Button>
                }
              >
                <ListItemText
                  primary={`${
                    draft.user.nickname || draft.user.username || draft.user._id
                  } · ${draft.day.format('YYYY-MM-DD')}`}
                  secondary={`${describe(draft.before)} → ${describe(
                    applyScheduleChange(draft.before, draft.change),
                  )}`}
                />
              </ListItem>
            ))}
          </List>
        )}
      </DialogContent>
      <DialogActions>
        <Button disabled={saving} onClick={onClose}>
          返回预览
        </Button>
        <Button
          variant="contained"
          disabled={saving || !drafts.size}
          onClick={onConfirm}
        >
          {saving ? '保存中…' : '确认保存'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function SaveResult({ report }: { report: SaveReport }) {
  return (
    <Stack spacing={1} mb={2}>
      {report.saved > 0 && (
        <Alert severity="success">已确认 {report.saved} 项排班变更。</Alert>
      )}
      {report.failures.length > 0 && (
        <Alert severity="error">
          {report.failures.length} 项未保存，已保留草稿。
          <ul style={{ margin: '4px 0', paddingLeft: 20 }}>
            {report.failures.map(({ key, text }) => (
              <li key={key}>{text}</li>
            ))}
          </ul>
        </Alert>
      )}
      {report.refreshFailed && (
        <Alert severity="warning">表格暂未同步，将在下次自动同步时更新。</Alert>
      )}
    </Stack>
  );
}
