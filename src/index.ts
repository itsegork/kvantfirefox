import './styles.css';
import { getDetailLessonText, getLessonText, type CopyResult } from './lesson';
import { lessonPath } from './bridge';
import { copy, isHelper, requestLesson } from './transport';
import { readHelperLesson } from './helper';

const marker = 'data-kvant-copy';
const scheduleTitles = new Set(['Следующее занятие', 'Ближайшее занятие', 'Прошедшее занятие']);

function findLink(block: HTMLElement, label: string) {
  return Array.from(block.querySelectorAll<HTMLAnchorElement>('a.btn'))
    .find(link => link.textContent?.trim() === label);
}

function mountButtons(): void {
  if (!location.pathname.startsWith('/admin/teacher-study')) return;
  const isDetail = lessonPath.test(location.pathname);

  for (const block of document.querySelectorAll<HTMLElement>('.block.block-themed')) {
    if (block.querySelector(`[${marker}]`)) continue;

    const title = block.querySelector('.block-title')?.textContent?.replace(/\s+/g, ' ').trim();
    if (title && scheduleTitles.has(title)) {
      const anchor = findLink(block, 'Материалы урока') ?? findLink(block, 'Детали урока');
      if (anchor) {
        anchor.before(createCopyButton(() => getScheduleText(block)));
        continue;
      }
    }

    if (!isDetail || !block.querySelector(':scope > .block-header')) continue;
    const tabs = block.querySelector(':scope > .block .nav-tabs');
    const start = Array.from(tabs?.querySelectorAll('button') ?? [])
      .find(button => button.textContent?.trim() === 'Начать урок');
    start?.before(createCopyButton(() => getDetailLessonText(block)));
  }
}

function getScheduleText(block: HTMLElement): CopyResult | Promise<CopyResult> {
  const text = getLessonText(block);
  if (text && !/^[—–-] \/ /.test(text)) return text;
  const details = findLink(block, 'Детали урока');
  if (!details) return { message: 'Ссылка урока не найдена' };
  return requestLesson(details.href)
    .then(reply => 'text' in reply ? reply.text : reply)
    .catch(() => ({ message: 'Не удалось загрузить урок' }));
}

function createCopyButton(getText: () => CopyResult | Promise<CopyResult>): HTMLElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'kvant-copy-button';
  button.setAttribute(marker, '');
  button.textContent = 'Копировать тему урока';

  const notice = document.createElement('span');
  notice.className = 'kvant-copy-notice';
  notice.setAttribute('role', 'status');

  let timer: ReturnType<typeof setTimeout>;

  button.addEventListener('click', async () => {
    clearTimeout(timer);
    button.disabled = true;
    try {
      const result = getText();
      if (result instanceof Promise) notice.textContent = 'Загрузка урока…';
      const value = await result;
      if (typeof value === 'string' && value) {
        await copy(value);
        notice.textContent = 'Скопировано!';
      } else {
        notice.textContent = typeof value === 'object' && value ? value.message : 'Тема не найдена';
      }
    } catch {
      notice.textContent = 'Не удалось скопировать';
    } finally {
      button.disabled = false;
    }
    timer = setTimeout(() => { notice.textContent = ''; }, 2000);
  });

  const wrapper = document.createElement('span');
  wrapper.className = 'kvant-copy-wrap';
  wrapper.append(button, notice);

  return wrapper;
}

if (isHelper() && lessonPath.test(location.pathname)) {
  readHelperLesson();
} else {
  mountButtons();

  let scheduled = false;
  new MutationObserver(() => {
    if (scheduled) return;

    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; mountButtons(); });
  }).observe(document.body, { childList: true, subtree: true });
}
