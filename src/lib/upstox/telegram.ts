/** Creates invite links to the VIP group through the Telegram Bot API. Server-only. */
import type { UpstoxConfig } from './config';

export interface Invite {
  link: string;
  createdAt: number;
  expiresAt: number;
}

async function call<T>(token: string, method: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(7000),
    });
  } catch (err) {
    // The URL contains the bot token: pass on the error's name only.
    throw new Error(`Telegram could not be reached (${(err as Error).name})`);
  }
  const data = (await res.json().catch(() => null)) as { ok?: boolean; result?: T; description?: string } | null;
  if (!data?.ok || !data.result) throw new Error(`Telegram ${method}: ${data?.description ?? `HTTP ${res.status}`}`);
  return data.result;
}

/** `name` is visible to group admins only, so they can trace a link to its claim reference. */
export async function createInvite(t: UpstoxConfig['telegram'], name: string): Promise<Invite> {
  const createdAt = Date.now();
  const expiresAt = createdAt + t.expiryHours * 3_600_000;
  const { invite_link: link } = await call<{ invite_link?: string }>(t.botToken, 'createChatInviteLink', {
    chat_id: t.chatId,
    name: name.slice(0, 32),
    expire_date: Math.floor(expiresAt / 1000),
    member_limit: t.memberLimit,
  });
  if (!link?.startsWith('https://t.me/')) throw new Error('Telegram createChatInviteLink: unexpected reply');
  return { link, createdAt, expiresAt };
}

export async function revokeInvite(t: UpstoxConfig['telegram'], link: string): Promise<void> {
  await call(t.botToken, 'revokeChatInviteLink', { chat_id: t.chatId, invite_link: link });
}
