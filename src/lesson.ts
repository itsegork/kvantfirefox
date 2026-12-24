import type { LessonReply } from './bridge';
import { text } from './dom';
import { getStudent } from './student';

function groupName(root: Element): string | undefined {
  const group = Array.from(root.querySelectorAll('.block-options div'), text)
    .find(line => line.startsWith('Группа:'));
  const name = group?.slice('Группа:'.length).trim();
  return name && !/^[—–-]$/.test(name) ? name : undefined;
}

export function formatLesson(topic?: string, name?: string): LessonReply {
  if (!topic) return { message: 'Тема не найдена' };
  const lesson = topic.replace(/\.$/, '');
  return { text: name ? `${name} / ${lesson}` : lesson };
}

export function readSchedule(block: HTMLElement) {
  const topic = Array.from(block.querySelectorAll('h4'), text).find(line => line.startsWith('Урок:'));
  return { topic, group: groupName(block) };
}

type DetailResult = LessonReply & { retry?: boolean };

export function readDetail(block: HTMLElement): DetailResult {
  const header = block.querySelector(':scope > .block-header');
  const title = Array.from(header?.querySelectorAll('.block-title > div') ?? [], text)
    .find(line => /^Урок\s/.test(line));
  const match = title?.match(/^Урок\s*(\([^)]*\))\s*:\s*(.+)$/);
  if (!header || !match) return { message: 'Тема не найдена', retry: true };

  const topic = `Урок: ${match[1]} ${match[2]}`;
  const group = groupName(header);
  if (group) return formatLesson(topic, group);

  const student = getStudent(block);
  switch (student.kind) {
    case 'student': return formatLesson(topic, student.name);
    case 'multiple': return { message: 'Несколько учеников. Скопируйте вручную' };
    case 'unavailable': return { message: 'Откройте вкладку «Прогресс урока»', retry: true };
    case 'empty': return { message: 'Ученик не найден', retry: true };
  }
}
