import { getErrorMessage } from '../../utils/common';
import type { ModelMessage, ModelRequest, ToolExecutor } from './types';

const MAX_MODEL_TURNS = 8;
const MAX_TOOL_CALLS = 24;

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
  messages: ModelMessage[],
  request: ModelRequest,
  execute: ToolExecutor,
  emit: (event: AgentEvent) => void,
  signal: AbortSignal,
): Promise<ModelMessage[]> {
  const history = [...messages];
  let totalCalls = 0;

  for (let turn = 0; turn < MAX_MODEL_TURNS; turn += 1) {
    signal.throwIfAborted();
    // eslint-disable-next-line no-await-in-loop
    const message = await request(
      history,
      (text) => emit({ type: 'message_delta', text }),
      signal,
    );
    signal.throwIfAborted();
    history.push(message);
    emit({ type: 'message_end', text: message.content });

    const calls = message.tool_calls ?? [];
    if (!calls.length) return history;
    totalCalls += calls.length;
    if (totalCalls > MAX_TOOL_CALLS) break;

    for (let index = 0; index < calls.length; index += 1) {
      signal.throwIfAborted();
      const call = calls[index];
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
      emit({ type: 'tool_end' });
    }
  }

  throw new Error('已达到本条指令的执行步数上限，可继续查看当前草稿');
}
