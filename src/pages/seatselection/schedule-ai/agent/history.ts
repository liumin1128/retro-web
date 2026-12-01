import type { ModelMessage } from './types';

const MAX_REQUEST_MESSAGES = 512;
const MAX_REQUEST_BYTES = 1024 * 1024;
const RECENT_HISTORY_MESSAGES = 80;

function lastUserIndex(messages: ModelMessage[]) {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index].role === 'user') return index;
  }
  return -1;
}

export function recentHistory(messages: ModelMessage[]) {
  if (messages.length <= RECENT_HISTORY_MESSAGES) return messages;
  const index = messages.findIndex(
    (message, i) =>
      i >= messages.length - RECENT_HISTORY_MESSAGES && message.role === 'user',
  );
  if (index !== -1) return messages.slice(index);

  const lastUser = lastUserIndex(messages);
  return lastUser === -1
    ? []
    : [messages[lastUser], messages[messages.length - 1]];
}

export function serializeScheduleRequest(
  messages: ModelMessage[],
  today: string,
  viewDate: string,
) {
  const serialize = (history: ModelMessage[]) =>
    JSON.stringify({ messages: history, today, viewDate });
  const body = serialize(messages);
  const encoder = new TextEncoder();
  if (
    messages.length <= MAX_REQUEST_MESSAGES &&
    encoder.encode(body).length <= MAX_REQUEST_BYTES
  ) {
    return body;
  }

  const lastUser = lastUserIndex(messages);
  if (lastUser === -1) return body;
  const instruction = messages[lastUser];
  let bytes = encoder.encode(serialize([instruction])).length;
  let turnBytes = 0;
  let start = messages.length;

  // Keep the current instruction and whole assistant turns with their tool results.
  for (let index = messages.length - 1; index > lastUser; index -= 1) {
    const message = messages[index];
    turnBytes += encoder.encode(JSON.stringify(message)).length + 1;
    if (message.role === 'assistant') {
      if (
        bytes + turnBytes > MAX_REQUEST_BYTES ||
        messages.length - index + 1 > MAX_REQUEST_MESSAGES
      ) {
        break;
      }
      bytes += turnBytes;
      turnBytes = 0;
      start = index;
    }
  }

  return serialize([instruction, ...messages.slice(start)]);
}
