import { useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type useScheduleChat from '../agent/useScheduleChat';

interface Props {
  chat: ReturnType<typeof useScheduleChat>;
  disabled: boolean;
}

export default function ChatPanel({ chat, disabled }: Props) {
  const { entries, streaming, activity, running, send, stop } = chat;
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scroll = scrollRef.current;
    if (scroll) scroll.scrollTop = scroll.scrollHeight;
  }, [entries, streaming, activity, running]);

  function submit() {
    if (disabled || running || !input.trim()) return;
    send(input);
    setInput('');
  }

  return (
    <Paper
      component="section"
      variant="outlined"
      aria-label="AI 排班对话"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: { xs: 460, md: 'min(680px, calc(100dvh - 165px))' },
        minHeight: 360,
        position: { md: 'sticky' },
        top: 8,
      }}
    >
      <Typography
        component="h2"
        variant="subtitle1"
        fontWeight={600}
        sx={{ px: 2, py: 1.5, borderBottom: 1, borderColor: 'divider' }}
      >
        AI 排班助手
      </Typography>
      <Stack
        ref={scrollRef}
        role="log"
        spacing={1.5}
        sx={{ flex: 1, overflowY: 'auto', p: 2 }}
      >
        {!entries.length && (
          <Typography variant="body2" color="text.secondary">
            试试「切到下个月，把我 12 号设为 WFH，并查一下 13 号的空闲座位」。
          </Typography>
        )}
        {entries.map(({ id, role, text }) => (
          <Typography
            key={id}
            variant="body2"
            sx={{
              alignSelf: role === 'user' ? 'flex-end' : 'flex-start',
              bgcolor: role === 'user' ? 'action.selected' : undefined,
              color: role === 'notice' ? 'text.secondary' : undefined,
              borderRadius: 2,
              px: role === 'user' ? 1.5 : 0,
              py: role === 'user' ? 0.75 : 0,
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere',
            }}
          >
            {text}
          </Typography>
        ))}
        {streaming && (
          <Typography
            variant="body2"
            sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
          >
            {streaming}
          </Typography>
        )}
        {running && (
          <Box role="status">
            <Typography variant="caption" color="text.secondary">
              {activity || 'DeepSeek 正在回复'}
            </Typography>
            <LinearProgress sx={{ mt: 0.5 }} />
          </Box>
        )}
      </Stack>

      <Stack
        component="form"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        direction="row"
        alignItems="flex-end"
        spacing={1}
        sx={{ p: 1.5, borderTop: 1, borderColor: 'divider' }}
      >
        <TextField
          label="排班指令"
          size="small"
          multiline
          minRows={2}
          maxRows={4}
          fullWidth
          value={input}
          disabled={disabled}
          onChange={(event) => setInput(event.target.value)}
          inputProps={{ maxLength: 2000 }}
          onKeyDown={(event) => {
            if (
              event.key === 'Enter' &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              submit();
            }
          }}
        />
        {running ? (
          <Button
            type="button"
            variant="outlined"
            onClick={stop}
            sx={{ flexShrink: 0 }}
          >
            停止
          </Button>
        ) : (
          <Button
            type="submit"
            variant="contained"
            disabled={disabled || !input.trim()}
            sx={{ flexShrink: 0 }}
          >
            发送
          </Button>
        )}
      </Stack>
    </Paper>
  );
}
