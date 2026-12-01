import { getErrorMessage } from '../../utils/common';
import type {
  ModelMessage,
  ModelRequest,
  ToolCall,
  ToolExecutor,
} from './types';

const MAX_MODEL_TURNS = 64;
const MAX_TOOL_CALLS = 192;

export interface AgentCheckpoint {
  messages: ModelMessage[];
  pendingCalls: ToolCall[];
}

type AgentResult =
  | { status: 'completed'; messages: ModelMessage[] }
  | { status: 'paused'; checkpoint: AgentCheckpoint };

export type AgentEvent =
  | { type: 'message_delta'; text: string }
  | { type: 'message_end'; text: string | null }
  | { type: 'tool_start'; name: string }
  | { type: 'tool_end' };

function parseArguments(value: string): Record<string, unknown> {
  const args: unknown = JSON.parse(value);
  if (typeof args !== 'object' || !args || Array.isArray(args)) {
    throw new Error('工具参数必须是 JSON 对象');
  }
  return args as Record<string, unknown>;
}

export async function runScheduleAgent(
  checkpoint: AgentCheckpoint,
  request: ModelRequest,
  execute: ToolExecutor,
  emit: (event: AgentEvent) => void,
  signal: AbortSignal,
): Promise<AgentResult> {
  const history = [...checkpoint.messages];
  let calls = checkpoint.pendingCalls;
  let nextCall = 0;
  let modelTurns = 0;

  for (let toolCalls = 0; toolCalls < MAX_TOOL_CALLS; toolCalls += 1) {
    signal.throwIfAborted();
    if (nextCall === calls.length) {
      if (modelTurns === MAX_MODEL_TURNS) break;

      // eslint-disable-next-line no-await-in-loop
      const message = await request(
        history,
        (text) => emit({ type: 'message_delta', text }),
        signal,
      );
      signal.throwIfAborted();
      modelTurns += 1;
      history.push(message);
      emit({ type: 'message_end', text: message.content });
      calls = message.tool_calls ?? [];
      nextCall = 0;
      if (!calls.length) return { status: 'completed', messages: history };
    }

    const call = calls[nextCall];
    const { name, arguments: args } = call.function;
    emit({ type: 'tool_start', name });

    let result: object;
    try {
      // eslint-disable-next-line no-await-in-loop
      result = await execute(name, parseArguments(args), signal);
    } catch (error) {
      signal.throwIfAborted();
      result = { error: getErrorMessage(error) };
    }
    signal.throwIfAborted();
    history.push({
      role: 'tool',
      tool_call_id: call.id,
      content: JSON.stringify(result),
    });
    nextCall += 1;
    emit({ type: 'tool_end' });
  }

  return {
    status: 'paused',
    checkpoint: { messages: history, pendingCalls: calls.slice(nextCall) },
  };
}
