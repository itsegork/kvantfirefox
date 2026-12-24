export type LessonReply = { text: string } | { message: string };

type Request = { type: 'kvant-request'; url: string };
type Result = { type: 'kvant-result'; reply: LessonReply };
type Sender = { tab?: { id?: number }; url?: string };
type Listener = (message: Request | Result, sender: Sender, respond: (reply: LessonReply) => void) => boolean | void;

// Только используемые методы Firefox. Ответ ожидается лишь на запрос из расписания.
declare const browser: {
  runtime: {
    sendMessage(message: Request): Promise<LessonReply>;
    sendMessage(message: Result): Promise<void>;
    onMessage: { addListener(listener: Listener): void };
  };
  tabs: {
    create(options: { url: string; active: boolean }): Promise<{ id?: number }>;
    remove(id: number): Promise<void>;
    onRemoved: { addListener(listener: (id: number) => void): void };
  };
};

export const extension = browser;
export const helperHash = '#kvant-copy-helper';
export const lessonPath = /^\/admin\/teacher-study\/\d+\/?$/;
export const erpOrigin = 'https://erp.kvantastica.ru';
export const timeoutMs = 20_000;

export function isLessonLink(link: URL | HTMLAnchorElement): boolean {
  return link.origin === erpOrigin && lessonPath.test(link.pathname);
}
