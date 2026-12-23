import { extension, helperHash, lessonPath, type LessonReply } from './bridge';

declare function GM_openInTab(url: string, options: { active: boolean }): { close(): void; closed: boolean };
declare function GM_setClipboard(text: string, type: string): void;

const userscript = typeof GM_openInTab === 'function';
const channelPattern = /^#kvant-copy-helper-[a-f0-9-]{36}$/;

export function isHelper(): boolean {
  return userscript ? channelPattern.test(location.hash) : location.hash === helperHash;
}

export async function copy(text: string): Promise<void> {
  if (userscript) GM_setClipboard(text, 'text');
  else await navigator.clipboard.writeText(text);
}

export function sendResult(reply: LessonReply): void {
  if (!userscript) {
    void extension.runtime.sendMessage({ type: 'kvant-result', reply }).catch(() => {});
    return;
  }
  const channel = new BroadcastChannel(location.hash);
  channel.postMessage(reply);
  channel.close();
}

export async function requestLesson(href: string): Promise<LessonReply> {
  const url = new URL(href);
  if (url.origin !== 'https://erp.kvantastica.ru' || !lessonPath.test(url.pathname)) {
    return { message: 'Некорректная ссылка урока' };
  }
  if (!userscript) return extension.runtime.sendMessage({ type: 'kvant-request', url: href });

  // Отдельный канал на каждый запрос. Данные не попадают в хранилище скрипта.
  url.search = '?tab=plan';
  url.hash = helperHash + '-' + crypto.randomUUID();
  return new Promise(resolve => {
    const channel = new BroadcastChannel(url.hash);
    let tab: ReturnType<typeof GM_openInTab>;
    function finish(reply: LessonReply) {
      clearTimeout(timeout);
      clearInterval(poll);
      window.removeEventListener('pagehide', cancel);
      channel.close();
      resolve(reply);
      if (tab && !tab.closed) tab.close();
    }
    const cancel = () => finish({ message: 'Вкладка урока закрыта' });
    const timeout = setTimeout(() => finish({ message: 'Урок не загрузился. Откройте его вручную' }), 20000);
    const poll = setInterval(() => { if (tab?.closed) cancel(); }, 500);
    window.addEventListener('pagehide', cancel);
    channel.onmessage = event => finish(event.data);
    try {
      tab = GM_openInTab(url.href, { active: false });
    } catch {
      finish({ message: 'Не удалось открыть урок' });
    }
  });
}
