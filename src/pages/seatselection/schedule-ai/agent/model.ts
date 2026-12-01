import { API_URL, USER_TOKEN } from '@/configs/base';
import { getStorage } from '@/utils/store';
import { readDeepSeekStream } from './deepseekStream';
import { serializeScheduleRequest } from './history';
import type { ModelMessage } from './types';

export async function requestScheduleModel(
  messages: ModelMessage[],
  today: string,
  viewDate: string,
  onText: (text: string) => void,
  signal: AbortSignal,
) {
  const token = getStorage(USER_TOKEN);
  if (typeof token !== 'string' || !token)
    throw new Error('请登录后使用 AI 排班');

  const response = await fetch(
    `${API_URL.replace(/\/$/, '')}/schedule-ai/chat`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: serializeScheduleRequest(messages, today, viewDate),
      signal,
    },
  );

  if (!response.ok) {
    if (response.status === 401) throw new Error('请重新登录后使用 AI 排班');
    const error: { message?: string } | undefined = await response
      .json()
      .catch(() => undefined);
    throw new Error(
      typeof error?.message === 'string' ? error.message : 'AI 排班请求失败',
    );
  }
  if (!response.body) throw new Error('浏览器未收到模型响应');
  return readDeepSeekStream(response.body, onText);
}
