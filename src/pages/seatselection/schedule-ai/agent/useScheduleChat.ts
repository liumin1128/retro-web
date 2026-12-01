import { useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../../utils/common';
import { recentHistory } from './history';
import { runScheduleAgent } from './loop';
import type { AgentCheckpoint } from './loop';
import { toolNames } from './scheduleTools';
import type { ModelMessage, ModelRequest, ToolExecutor } from './types';

export interface ChatEntry {
  id: number;
  role: 'user' | 'assistant' | 'notice';
  text: string;
}

const STOPPED_MESSAGE = '已停止。已暂存的改动仍可预览。';

type ChatStatus = 'idle' | 'running' | 'paused';

export default function useScheduleChat(
  request: ModelRequest,
  execute: ToolExecutor,
) {
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [streaming, setStreaming] = useState('');
  const [activity, setActivity] = useState('');
  const [status, setStatus] = useState<ChatStatus>('idle');
  const history = useRef<ModelMessage[]>([]);
  const sequence = useRef(0);
  const active = useRef<AbortController>();
  const pausedRun = useRef<AgentCheckpoint>();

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

  async function run(checkpoint: AgentCheckpoint) {
    const controller = new AbortController();
    active.current = controller;
    setStatus('running');

    try {
      const result = await runScheduleAgent(
        checkpoint,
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
      if (active.current !== controller) return;
      controller.signal.throwIfAborted();
      if (result.status === 'paused') {
        pausedRun.current = result.checkpoint;
      } else {
        history.current = recentHistory(result.messages);
      }
    } catch (error) {
      if (active.current === controller) {
        addEntry(
          'notice',
          controller.signal.aborted ? STOPPED_MESSAGE : getErrorMessage(error),
        );
      }
    } finally {
      if (active.current === controller) {
        setActivity('');
        setStreaming('');
        setStatus(pausedRun.current ? 'paused' : 'idle');
        active.current = undefined;
      }
    }
  }

  async function send(text: string) {
    const content = text.trim();
    if (!content || active.current || pausedRun.current) return;
    addEntry('user', content);
    await run({
      messages: [...history.current, { role: 'user', content }],
      pendingCalls: [],
    });
  }

  async function resume() {
    const checkpoint = pausedRun.current;
    if (!checkpoint || active.current) return;
    pausedRun.current = undefined;
    await run(checkpoint);
  }

  function stop() {
    if (pausedRun.current) {
      pausedRun.current = undefined;
      setStatus('idle');
      addEntry('notice', STOPPED_MESSAGE);
      return;
    }
    active.current?.abort();
  }

  return {
    entries,
    streaming,
    activity,
    running: status === 'running',
    paused: status === 'paused',
    send,
    resume,
    stop,
  };
}
