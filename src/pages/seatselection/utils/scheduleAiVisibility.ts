const SCHEDULE_AI_USERNAMES = new Set([
  'oavDF5tks1XJelARDl92AATJLsjs',
  'oavDF5vQVX2LTlOa-xPwDwG_RwdY',
]);

export function canSeeScheduleAi(username?: string | null) {
  return typeof username === 'string' && SCHEDULE_AI_USERNAMES.has(username);
}
