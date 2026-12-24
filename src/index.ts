import './styles.css';
import { extension, helperHash, isLessonLink, lessonPath, type LessonReply } from './bridge';
import { cardSelector, tabsSelector, text } from './dom';
import { formatLesson, readDetail, readSchedule } from './lesson';
import { readHelperLesson } from './helper';

const scheduleTitles = new Set(['Следующее занятие', 'Ближайшее занятие', 'Прошедшее занятие']);
const lessonLinks = ['Детали урока', 'Домашнее задание'];
const detailActions = ['Начать урок', 'Начать видеосвязь', 'Завершить урок'];
const scheduleActions = ['Материалы урока', ...lessonLinks];

function findAnchor(root: Element, labels: string[]): Element | undefined {
  const actions = Array.from(root.querySelectorAll('a, button'), el => ({ el, label: text(el) }));
  for (const label of labels) {
    const action = actions.find(item => item.label === label);
    if (action) return action.el;
  }
}

function getScheduleText(block: HTMLElement): LessonReply | Promise<LessonReply> {
  const { topic, group } = readSchedule(block);
  if (topic && group) return formatLesson(topic, group);

  // Когда в карточке нет ссылки на урок, копируем доступную тему без имени.
  const link = Array.from(block.querySelectorAll<HTMLAnchorElement>('a[href]'))
    .find(el => lessonLinks.includes(text(el)) && isLessonLink(el));
  if (!link) return formatLesson(topic);
  return extension.runtime.sendMessage({ type: 'kvant-request', url: link.href })
    .catch(() => ({ message: 'Не удалось загрузить урок' }));
}

function createCopyButton(getText: () => LessonReply | Promise<LessonReply>): HTMLElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'kvant-copy-button';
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
      const reply = await result;
      if ('text' in reply) {
        await navigator.clipboard.writeText(reply.text);
        notice.textContent = 'Скопировано!';
      } else {
        notice.textContent = reply.message;
      }
    } catch {
      notice.textContent = 'Не удалось скопировать';
    } finally {
      button.disabled = false;
      timer = setTimeout(() => { notice.textContent = ''; }, 2_000);
    }
  });

  const wrapper = document.createElement('span');
  wrapper.className = 'kvant-copy-wrap';
  wrapper.append(button, notice);
  return wrapper;
}

function mountButtons(): void {
  if (!location.pathname.startsWith('/admin/teacher-study')) return;
  const isDetail = lessonPath.test(location.pathname);
  for (const block of document.querySelectorAll<HTMLElement>(cardSelector)) {
    if (block.querySelector('.kvant-copy-button')) continue;
    const title = text(block.querySelector('.block-title'));
    const anchor = scheduleTitles.has(title) && findAnchor(block, scheduleActions);
    if (anchor) {
      anchor.before(createCopyButton(() => getScheduleText(block)));
      continue;
    }

    if (!isDetail || !block.querySelector(':scope > .block-header')) continue;
    const tabs = block.querySelector(tabsSelector);
    const action = tabs && findAnchor(tabs, detailActions);
    action?.before(createCopyButton(() => readDetail(block)));
  }
}

function watchLessons(): void {
  let scheduled = false;
  const observer = new MutationObserver(changes => {
    if (scheduled || changes.every(change => change.target instanceof Element &&
      change.target.closest('.kvant-copy-wrap'))) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      mountButtons();
    });
  });
  mountButtons();
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
}

if (location.hash === helperHash && lessonPath.test(location.pathname)) {
  readHelperLesson();
} else {
  watchLessons();
}
