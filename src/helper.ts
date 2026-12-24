import { extension, timeoutMs, type LessonReply } from './bridge';
import { cardSelector, findByText, tabsSelector } from './dom';
import { readDetail } from './lesson';

export function readHelperLesson(): void {
  let openedProgress = false;
  const observer = new MutationObserver(check);
  // Оставляем время на доставку ответа до закрытия вкладки фоновым скриптом.
  const timer = setTimeout(() => {
    finish({ message: 'Ученик не найден. Откройте урок вручную' });
  }, timeoutMs - 3_000);

  function finish(reply: LessonReply): void {
    observer.disconnect();
    clearTimeout(timer);
    void extension.runtime.sendMessage({ type: 'kvant-result', reply }).catch(() => {});
  }

  function check(): void {
    for (const block of document.querySelectorAll<HTMLElement>(cardSelector)) {
      const tabs = block.querySelector(tabsSelector);
      if (!tabs || !block.querySelector(':scope > .block-header .block-title > div')) continue;

      const result = readDetail(block);
      if (!result.retry) return finish(result);
      if (openedProgress) return;

      const progress = findByText(tabs, 'a, button', 'Прогресс урока');
      if (progress) {
        openedProgress = true;
        progress.click();
      }
      return;
    }
  }

  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  check();
}
