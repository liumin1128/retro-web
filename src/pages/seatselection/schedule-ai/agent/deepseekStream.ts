import type { AssistantMessage, ToolCall } from './types';

interface CompletionChunk {
  error?: object;
  choices?: {
    finish_reason?: string | null;
    delta?: {
      content?: string | null;
      tool_calls?: {
        index: number;
        id?: string;
        function?: { name?: string; arguments?: string };
      }[];
    };
  }[];
}

export async function readDeepSeekStream(
  stream: ReadableStream<Uint8Array>,
  onText: (text: string) => void,
): Promise<AssistantMessage> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  const calls = new Map<number, ToolCall>();
  let buffer = '';
  let content = '';
  let finishReason: string | undefined;
  let completed = false;

  try {
    while (!completed) {
      // eslint-disable-next-line no-await-in-loop
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = done ? '' : frames.pop() ?? '';

      for (let index = 0; index < frames.length; index += 1) {
        const data = frames[index]
          .split(/\r?\n/)
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart())
          .join('\n');
        if (data.trim() === '[DONE]') {
          completed = true;
          break;
        }

        if (data) {
          const chunk = JSON.parse(data) as CompletionChunk;
          if (chunk.error) throw new Error('DeepSeek 返回错误，请稍后重试');
          const choice = chunk.choices?.[0];
          finishReason = choice?.finish_reason ?? finishReason;

          if (choice?.delta?.content) {
            content += choice.delta.content;
            onText(choice.delta.content);
          }
          choice?.delta?.tool_calls?.forEach((part) => {
            const call = calls.get(part.index) ?? {
              id: '',
              type: 'function',
              function: { name: '', arguments: '' },
            };
            call.id = part.id ?? call.id;
            call.function.name = part.function?.name ?? call.function.name;
            call.function.arguments += part.function?.arguments ?? '';
            calls.set(part.index, call);
          });
        }
      }
      if (done) break;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }

  if (
    !completed ||
    (finishReason !== 'stop' && finishReason !== 'tool_calls')
  ) {
    throw new Error('DeepSeek 回复未完整结束，请重试');
  }

  const toolCalls = [...calls.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, call]) => call);
  if (
    toolCalls.some((call) => !call.id || !call.function.name) ||
    (finishReason === 'tool_calls' && toolCalls.length === 0)
  ) {
    throw new Error('DeepSeek 返回了不完整的工具调用');
  }

  return {
    role: 'assistant',
    content: content || null,
    ...(toolCalls.length ? { tool_calls: toolCalls } : {}),
  };
}
