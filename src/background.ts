import { erpOrigin, extension, helperHash, isLessonLink, timeoutMs, type LessonReply } from './bridge';

type Respond = (reply: LessonReply) => void;
type Pending = { respond: Respond; path: string; timer: ReturnType<typeof setTimeout> };
const pending = new Map<number, Pending>();

function finish(id: number, reply: LessonReply, close = true): void {
  const entry = pending.get(id);
  if (!entry) return;
  pending.delete(id);
  clearTimeout(entry.timer);
  if (close) void extension.tabs.remove(id).catch(() => {});
  entry.respond(reply);
}

function parseURL(value?: string): URL | undefined {
  if (!value) return;
  try {
    return new URL(value);
  } catch {
    return;
  }
}

async function openLesson(url: URL, respond: Respond): Promise<void> {
  url.search = '?tab=plan';
  url.hash = helperHash;
  const tab = await extension.tabs.create({ url: url.href, active: false });
  const id = tab.id;
  if (id === undefined) throw new Error('Вкладка без идентификатора');

  const timer = setTimeout(() => {
    finish(id, { message: 'Урок не загрузился. Откройте его вручную' });
  }, timeoutMs);
  pending.set(id, { respond, path: url.pathname.replace(/\/$/, ''), timer });
}

extension.tabs.onRemoved.addListener(id => finish(id, { message: 'Вкладка урока закрыта' }, false));

extension.runtime.onMessage.addListener((message, sender, respond) => {
  const source = parseURL(sender.url);
  if (message?.type === 'kvant-result') {
    const id = sender.tab?.id;
    if (id === undefined || !source || !isLessonLink(source)) return;
    if (pending.get(id)?.path !== source.pathname.replace(/\/$/, '')) return;
    const reply = message.reply;
    if (!reply || typeof reply !== 'object') return;
    if ('text' in reply && typeof reply.text === 'string' && reply.text.trim()) {
      finish(id, { text: reply.text });
    } else if ('message' in reply && typeof reply.message === 'string') {
      finish(id, { message: reply.message });
    }
    return;
  }

  if (message?.type !== 'kvant-request') return;
  const url = parseURL(message.url);
  if (source?.origin !== erpOrigin || !url || !isLessonLink(url)) {
    respond({ message: 'Некорректная ссылка урока' });
    return;
  }
  void openLesson(url, respond).catch(() => respond({ message: 'Не удалось открыть урок' }));
  return true; // Канал ответа остаётся открытым до завершения поиска.
});
