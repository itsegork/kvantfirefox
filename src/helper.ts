import { sendResult as send } from './transport';
import { getDetailLessonText } from './lesson';

export function readHelperLesson(): void {
  const deadline = Date.now() + 17000;
  let openedProgress = false;
  function check(): void {
    const block = Array.from(document.querySelectorAll<HTMLElement>('.block.block-themed'))
      .find(element => element.querySelector(':scope > .block-header .block-title > div') &&
        element.querySelector(':scope > .block .nav-tabs'));
    if (block) {
      const result = getDetailLessonText(block);
      if (typeof result === 'string') { send({ text: result }); return; }
      if (result && result.message.startsWith('Несколько')) { send(result); return; }
      if (!openedProgress) {
        const tab = Array.from(block.querySelectorAll<HTMLElement>('.nav-tabs a'))
          .find(link => link.textContent?.trim() === 'Прогресс урока');
        if (tab) { openedProgress = true; tab.click(); }
      }
    }
    if (Date.now() >= deadline) { send({ message: 'Ученик не найден. Откройте урок вручную' }); return; }
    setTimeout(check, 250);
  }
  check();
}
