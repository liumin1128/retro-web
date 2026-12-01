export interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export interface AssistantMessage {
  role: 'assistant';
  content: string | null;
  tool_calls?: ToolCall[];
}

export type ModelMessage =
  | { role: 'user'; content: string }
  | AssistantMessage
  | { role: 'tool'; tool_call_id: string; content: string };

export type ModelRequest = (
  messages: ModelMessage[],
  onText: (text: string) => void,
  signal: AbortSignal,
) => Promise<AssistantMessage>;

export type ToolExecutor = (
  name: string,
  args: Record<string, unknown>,
  signal: AbortSignal,
) => Promise<object>;
