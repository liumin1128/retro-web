import { useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../../utils/common';
import { runScheduleAgent } from './loop';
import { toolNames } from './scheduleTools';
import type { ModelMessage, ModelRequest, ToolExecutor } from './types';

export interface ChatEntry {
  id: number;
  role: 'user' | 'assistant' | 'notice';
  text: string;
}

function recentHistory(messages: ModelMessage[]) {
  if (messages.length <= 80) return messages;
  const index = messages.findIndex(
    (message, i) => i >= messages.length - 80 && message.role === 'user',
  );
  return index === -1 ? [] : messages.slice(index);
}

export default function useScheduleChat(
  request: ModelRequest,
  execute: ToolExecutor,
) {
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [streaming, setStreaming] = useState('');
  const [activity, setActivity] = useState('');
  const [running, setRunning] = useState(false);
  const history = useRef<ModelMessage[]>([]);
  const sequence = useRef(0);
  const active = useRef<AbortController>();

  useEffect(
    () => () => {
      active.current?.abort();
      active.current = undefined;
    },
    [],
  );

  function addEntry(role: ChatEntry['role'], text: string) {
    const entry = { id: sequence.current, role, text };
    sequence.current += 1;
    setEntries((previous) => [...previous, entry]);
  }

  async function send(text: string) {
    const content = text.trim();
    if (!content || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setRunning(true);
    addEntry('user', content);

    try {
      const messages = await runScheduleAgent(
        [...history.current, { role: 'user', content }],
        request,
        execute,
        (event) => {
          if (active.current !== controller) return;
          switch (event.type) {
            case 'message_delta':
              setStreaming((previous) => previous + event.text);
              break;
            case 'message_end':
              if (event.text) addEntry('assistant', event.text);
              setStreaming('');
              break;
            case 'tool_start':
              setActivity(toolNames.get(event.name) || '执行排班操作');
              break;
            case 'tool_end':
              setActivity('');
              break;
            default:
              break;
          }
        },
        controller.signal,
      );
      history.current = recentHistory(messages);
    } catch (error) {
      if (active.current === controller) {
        addEntry(
          'notice',
          controller.signal.aborted
            ? '已停止。已暂存的改动仍可预览。'
            : getErrorMessage(error),
        );
      }
    } finally {
      if (active.current === controller) {
        setActivity('');
        setStreaming('');
        setRunning(false);
        active.current = undefined;
      }
    }
  }

  return {
    entries,
    streaming,
    activity,
    running,
    send,
    stop: () => active.current?.abort(),
  };
}
