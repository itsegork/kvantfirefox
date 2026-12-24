import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../dist/background.js', import.meta.url), 'utf8');
const schedule = 'https://erp.kvantastica.ru/admin/teacher-study';

function setup() {
  const opened = [], closed = [];
  const timers = new Map();
  let receive, onRemoved;
  const tabs = {
    onRemoved: { addListener(fn) { onRemoved = fn; } },
    async create(options) { return { id: opened.push(options) }; },
    async remove(id) { closed.push(id); }
  };
  runInNewContext(script, {
    URL,
    browser: { tabs, runtime: { onMessage: { addListener(fn) { receive = fn; } } } },
    setTimeout(fn, ms) { timers.set(fn, ms); return fn; },
    clearTimeout(fn) { timers.delete(fn); }
  });

  async function request(url, from = schedule) {
    const replies = [];
    const pending = receive({ type: 'kvant-request', url }, { url: from, tab: { id: 100 } },
      reply => replies.push({ ...reply }));
    if (!replies.length) assert.equal(pending, true);
    await setImmediate();
    return replies;
  }

  function result(id, text, url = opened[id - 1].url) {
    receive({ type: 'kvant-result', reply: { text } }, { url, tab: { id } }, () => {});
  }
  return { request, result, opened, closed, onRemoved, tabs, timers };
}

test('Ответы из фоновых вкладок приходят своим адресатам ровно один раз', async () => {
  const { request, result, opened, closed, timers } = setup();
  const first = await request(schedule + '/42?tab=homework#old');
  const second = await request(schedule + '/43');
  assert.equal(opened[0].url, schedule + '/42?tab=plan#kvant-copy-helper');
  assert.equal(opened[0].active, false);
  result(99, 'Чужой ответ', opened[0].url);
  result(2, 'Второй');
  result(2, 'Повтор');
  assert.deepEqual(first, []);
  result(1, 'Первый');
  assert.deepEqual(first, [{ text: 'Первый' }]);
  assert.deepEqual(second, [{ text: 'Второй' }]);
  assert.deepEqual(closed, [2, 1]);
  assert.equal(timers.size, 0);
});

test('При ручном закрытии не запрашивается повторное закрытие', async () => {
  const { request, onRemoved, result, closed, timers } = setup();
  const replies = await request(schedule + '/42');
  onRemoved(1);
  result(1, 'Поздний ответ');
  assert.deepEqual(replies, [{ message: 'Вкладка урока закрыта' }]);
  assert.deepEqual(closed, []);
  assert.equal(timers.size, 0);
});

test('Через 20 секунд ожидание прекращается, вкладка закрывается', async () => {
  const { request, result, closed, timers } = setup();
  const replies = await request(schedule + '/42');
  const [[expire, delay]] = timers;
  assert.equal(delay, 20_000);
  expire();
  result(1, 'Поздний ответ');
  assert.deepEqual(replies, [{ message: 'Урок не загрузился. Откройте его вручную' }]);
  assert.deepEqual(closed, [1]);
  assert.equal(timers.size, 0);
});

test('Ошибка создания вкладки сразу возвращается в расписание', async () => {
  const { request, tabs, timers } = setup();
  tabs.create = async () => { throw new Error('Вкладка недоступна'); };
  assert.deepEqual(await request(schedule + '/42'), [{ message: 'Не удалось открыть урок' }]);
  assert.equal(timers.size, 0);
});

test('Открываются только карточки уроков по запросу из ERP', async () => {
  const { request, opened } = setup();
  for (const [url, from] of [
    ['не адрес'], [schedule + '/архив'], ['https://example.org/admin/teacher-study/42'],
    [schedule + '/42', 'https://example.org']
  ]) {
    assert.deepEqual(await request(url, from), [{ message: 'Некорректная ссылка урока' }]);
  }
  assert.deepEqual(opened, []);
});

test('Ответ из той же вкладки после перехода к другому уроку игнорируется', async () => {
  const { request, result, closed } = setup();
  const replies = await request(schedule + '/42');
  result(1, 'Другой урок', schedule + '/73');
  result(1, 'Не из ERP', 'https://example.org/admin/teacher-study/42');
  assert.deepEqual(replies, []);
  assert.deepEqual(closed, []);
  result(1, 'Нужный урок', schedule + '/42/?tab=progress');
  assert.deepEqual(replies, [{ text: 'Нужный урок' }]);
});
