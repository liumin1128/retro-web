import { useEffect, useRef, useState } from 'react';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import KeyboardDoubleArrowRightRoundedIcon from '@mui/icons-material/KeyboardDoubleArrowRightRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import StopCircleRoundedIcon from '@mui/icons-material/StopCircleRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import type useScheduleChat from '../agent/useScheduleChat';

interface Props {
  chat: ReturnType<typeof useScheduleChat>;
  disabled: boolean;
  open: boolean;
  onClose: () => void;
}

export const CHAT_PANEL_WIDTH = 420;

export default function ChatPanel({ chat, disabled, open, onClose }: Props) {
  const { entries, streaming, activity, running, paused, send, resume, stop } =
    chat;
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputDisabled = disabled || paused;

  useEffect(() => {
    const scroll = scrollRef.current;
    if (scroll) scroll.scrollTop = scroll.scrollHeight;
  }, [entries, streaming, activity, running, paused, open]);

  function submit() {
    if (inputDisabled || running || !input.trim()) return;
    send(input);
    setInput('');
  }

  return (
    <Drawer
      anchor="right"
      variant="persistent"
      open={open}
      onClose={onClose}
      transitionDuration={240}
      PaperProps={{
        component: 'aside',
        id: 'schedule-ai-panel',
        'aria-label': 'AI 排班助手',
        sx: {
          width: { xs: '100vw', sm: CHAT_PANEL_WIDTH },
          maxWidth: '100vw',
          height: '100vh',
          maxHeight: '100vh',
          '@supports (height: 100dvh)': {
            height: '100dvh',
            maxHeight: '100dvh',
          },
          overflow: 'hidden',
          border: 0,
          borderLeft: 1,
          borderColor: 'divider',
          borderRadius: 0,
          bgcolor: 'background.paper',
          boxShadow: '-16px 0 40px rgba(22, 43, 54, 0.16)',
          pointerEvents: 'auto',
        },
      }}
    >
      <Box
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
        sx={{
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          minHeight: 0,
          isolation: 'isolate',
        }}
      >
        <Stack
          direction="row"
          alignItems="center"
          spacing={1.5}
          sx={{
            flexShrink: 0,
            px: 2.5,
            py: 2,
            borderBottom: 1,
            borderColor: 'divider',
          }}
        >
          <Box
            sx={{
              display: 'grid',
              flexShrink: 0,
              width: 40,
              height: 40,
              borderRadius: 2,
              placeItems: 'center',
              bgcolor: 'primary.main',
              color: 'primary.contrastText',
              boxShadow: '0 6px 16px rgba(0, 38, 107, 0.22)',
            }}
          >
            <AutoAwesomeRoundedIcon fontSize="small" />
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography
              id="schedule-ai-title"
              component="h2"
              variant="subtitle1"
              fontWeight={700}
              lineHeight={1.3}
            >
              AI 排班助手
            </Typography>
            <Typography
              variant="caption"
              color="text.secondary"
              noWrap
              component="p"
            >
              DeepSeek · 排班草稿工作区
            </Typography>
          </Box>
          <Tooltip title="收起侧边栏">
            <IconButton
              aria-label="收起 AI 排班助手"
              aria-controls="schedule-ai-panel"
              aria-expanded
              onClick={onClose}
            >
              <KeyboardDoubleArrowRightRoundedIcon />
            </IconButton>
          </Tooltip>
        </Stack>

        <Stack
          ref={scrollRef}
          role="log"
          aria-live="polite"
          spacing={1.5}
          sx={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            overscrollBehavior: 'contain',
            px: 2.5,
            py: 2,
          }}
        >
          {!entries.length && (
            <Box
              sx={{
                border: 1,
                borderColor: 'divider',
                borderRadius: 2.5,
                bgcolor: 'action.hover',
                px: 2,
                py: 1.75,
              }}
            >
              <Typography
                variant="caption"
                color="primary"
                fontWeight={700}
                sx={{ display: 'block', mb: 0.75 }}
              >
                快速开始
              </Typography>
              <Typography variant="body2" color="text.secondary">
                试试「切到下个月，把我 12 号设为 WFH，并查一下 13
                号的空闲座位」。
              </Typography>
            </Box>
          )}
          {entries.map(({ id, role, text }) => {
            const isUser = role === 'user';
            const isNotice = role === 'notice';
            const bubbleBackground = isUser ? 'primary.main' : 'action.hover';
            const bubbleColor = isUser
              ? 'primary.contrastText'
              : 'text.primary';

            return (
              <Typography
                key={id}
                variant="body2"
                sx={{
                  alignSelf: isUser ? 'flex-end' : 'flex-start',
                  maxWidth: isNotice ? '100%' : '92%',
                  bgcolor: isNotice ? 'transparent' : bubbleBackground,
                  color: isNotice ? 'text.secondary' : bubbleColor,
                  borderRadius: isUser
                    ? '16px 16px 4px 16px'
                    : '16px 16px 16px 4px',
                  px: isNotice ? 0 : 1.5,
                  py: isNotice ? 0 : 1,
                  whiteSpace: 'pre-wrap',
                  overflowWrap: 'anywhere',
                }}
              >
                {text}
              </Typography>
            );
          })}
          {streaming && (
            <Typography
              variant="body2"
              sx={{
                maxWidth: '92%',
                alignSelf: 'flex-start',
                bgcolor: 'action.hover',
                borderRadius: '16px 16px 16px 4px',
                px: 1.5,
                py: 1,
                whiteSpace: 'pre-wrap',
                overflowWrap: 'anywhere',
              }}
            >
              {streaming}
            </Typography>
          )}
          {running && (
            <Box role="status" sx={{ maxWidth: '92%' }}>
              <Typography variant="caption" color="text.secondary">
                {activity || 'DeepSeek 正在回复'}
              </Typography>
              <LinearProgress sx={{ mt: 0.75, borderRadius: 1 }} />
            </Box>
          )}
          {paused && (
            <Stack
              spacing={1}
              sx={{ bgcolor: 'action.hover', borderRadius: 2, p: 1.5 }}
            >
              <Typography variant="body2">
                已达到本轮执行上限，是否继续当前任务？
              </Typography>
              <Stack direction="row" spacing={1}>
                <Button
                  variant="contained"
                  size="small"
                  onClick={resume}
                  disabled={disabled}
                >
                  继续执行
                </Button>
                <Button size="small" onClick={stop}>
                  停止任务
                </Button>
              </Stack>
            </Stack>
          )}
        </Stack>

        <Box
          component="form"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
          sx={{
            flexShrink: 0,
            px: 2,
            pt: 1.5,
            pb: 2,
            borderTop: 1,
            borderColor: 'divider',
            bgcolor: 'background.paper',
          }}
        >
          <TextField
            label="排班指令"
            placeholder="告诉 AI 你想如何调整排班…"
            size="small"
            multiline
            minRows={3}
            maxRows={6}
            fullWidth
            value={input}
            disabled={inputDisabled}
            onChange={(event) => setInput(event.target.value)}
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
            InputProps={{
              inputProps: { maxLength: 2000 },
              endAdornment: (
                <InputAdornment position="end">
                  <Tooltip title={running ? '停止生成' : '发送'}>
                    <IconButton
                      type={running ? 'button' : 'submit'}
                      aria-label={running ? '停止生成' : '发送排班指令'}
                      disabled={!running && (inputDisabled || !input.trim())}
                      onClick={(event) => {
                        event.stopPropagation();
                        if (running) stop();
                      }}
                      onPointerDown={(event) => event.stopPropagation()}
                      sx={{
                        width: 36,
                        height: 36,
                        borderRadius: 1,
                        bgcolor: running ? 'error.main' : 'primary.main',
                        color: running
                          ? 'error.contrastText'
                          : 'primary.contrastText',
                        transition: (theme) =>
                          theme.transitions.create([
                            'background-color',
                            'transform',
                          ]),
                        '&:hover': {
                          bgcolor: running ? 'error.dark' : 'primary.dark',
                          transform: 'translateY(-1px)',
                        },
                        '&.Mui-disabled': {
                          bgcolor: 'action.disabledBackground',
                          color: 'action.disabled',
                        },
                      }}
                    >
                      {running ? (
                        <StopCircleRoundedIcon fontSize="small" />
                      ) : (
                        <SendRoundedIcon fontSize="small" />
                      )}
                    </IconButton>
                  </Tooltip>
                </InputAdornment>
              ),
            }}
            sx={{
              '& .MuiOutlinedInput-root': {
                alignItems: 'flex-start',
                borderRadius: 1,
                pr: 0.75,
                pb: 0.75,
                transition: (theme) =>
                  theme.transitions.create(['border-color', 'box-shadow']),
              },
              '& .MuiOutlinedInput-notchedOutline': {
                borderColor: 'divider',
              },
              '& .MuiOutlinedInput-root:hover .MuiOutlinedInput-notchedOutline':
                {
                  borderColor: 'text.disabled',
                },
              '& .MuiOutlinedInput-root.Mui-focused': {
                boxShadow: '0 0 0 3px rgba(0, 38, 107, 0.10)',
              },
              '& .MuiInputAdornment-root': {
                alignSelf: 'flex-end',
                height: 'auto',
                ml: 1,
                mb: 0.25,
              },
            }}
          />
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', mt: 1, px: 0.25 }}
          >
            Enter 发送 · Shift + Enter 换行
          </Typography>
        </Box>
      </Box>
    </Drawer>
  );
}
