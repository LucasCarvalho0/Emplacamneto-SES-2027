import { createHash } from 'node:crypto';

export const SESSION_COOKIE = 'sese_session';
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
