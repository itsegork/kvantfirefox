import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { JSDOM } from 'jsdom';

const script = readFileSync(new URL('../dist/content.js', import.meta.url), 'utf8');
const schedule = 'https://erp.kvantastica.ru/admin/teacher-study';

function page(t, html, path = '') {
  const { window } = new JSDOM(`<div class="block block-themed">${html}</div>`, {
    url: schedule + path, runScripts: 'outside-only'
  });
  t.after(() => window.close());
  const copied = [], requests = [];
  window.requestAnimationFrame = fn => queueMicrotask(() => { if (window.document) fn(); });
  window.navigator.clipboard = { async writeText(value) { copied.push(value); } };
  window.browser = { runtime: { async sendMessage(request) {
    requests.push(request);
    return { text: 'Ученик / Урок: Тест' };
  } } };
  window.eval(script);
  const { document } = window;
  async function click() {
    const buttons = document.querySelectorAll('.kvant-copy-button');
    assert.equal(buttons.length, 1);
    buttons[0].click();
    await setImmediate();
    assert.equal(buttons[0].disabled, false);
    return document.querySelector('[role=status]').textContent;
  }
  return { document, copied, requests, click };
}

const homework = '<button>Домашнее задание</button>';
function card(title, group, actions) {
  return `<div class="block-title">${title}</div>
    <div class="block-options"><div>Группа: ${group}</div></div>
    <h4>Урок: (<span>1</span> из 2) Тест.</h4>${actions}`;
}

for (const title of ['Следующее занятие', 'Ближайшее занятие', 'Прошедшее занятие']) {
  test(title + ' — приоритет кнопок и формат копирования', async t => {
    const actions = homework + '<a href="/admin/teacher-study/42">Детали урока</a><a>Материалы урока</a>';
    const p = page(t, card(title, ' Группа&nbsp; 1 ', actions));
    assert.equal(p.document.querySelector('.kvant-copy-wrap').nextSibling.textContent, 'Материалы урока');
    assert.equal(await p.click(), 'Скопировано!');
    assert.deepEqual(p.copied, ['Группа 1 / Урок: (1 из 2) Тест']);
    assert.equal(p.requests.length, 0);
  });
}

test('Без группы и ссылки на урок копируется только тема', async t => {
  const p = page(t, card('Прошедшее занятие', '—', homework));
  await p.click();
  assert.deepEqual(p.copied, ['Урок: (1 из 2) Тест']);
  assert.equal(p.requests.length, 0);
});

test('После перерисовки карточки используется текущая ссылка на урок', async t => {
  const p = page(t, '');
  p.document.querySelector('.block').innerHTML = card('Прошедшее занятие', '',
    '<a href="/admin/teacher-study/1">Домашнее задание</a>');
  await setImmediate();
  p.document.querySelector('a').href = schedule + '/42';
  await p.click();
  assert.equal(p.requests[0].url, schedule + '/42');
  assert.deepEqual(p.copied, ['Ученик / Урок: Тест']);
});

function detail(names) {
  return `<div class="block-header"><div class="block-title"><div>Урок (2 из 5): Тема.</div></div></div>
    <div class="block"><div class="nav-tabs"><button>Начать урок</button></div>
    <div class="tab-content"><table><thead><tr><th>№</th><th>Ученик</th></tr></thead>
    <tbody>${names.map(name => `<tr><td>1</td><td>${name}</td></tr>`).join('')}</tbody></table></div></div>`;
}

test('В карточке без строки группы подставляется один ученик', async t => {
  const p = page(t, detail(['Иван  Тестов']), '/42/');
  await p.click();
  assert.deepEqual(p.copied, ['Иван Тестов / Урок: (2 из 5) Тема']);
});

test('Несколько учеников или пустая таблица — буфер не меняется', async t => {
  const p = page(t, detail(['Первый', 'Второй']), '/42');
  assert.match(await p.click(), /Несколько/);
  p.document.querySelector('tbody').replaceChildren();
  assert.equal(await p.click(), 'Ученик не найден');
  assert.deepEqual(p.copied, []);
});

test('После ошибки буфера кнопку можно нажать ещё раз', async t => {
  const p = page(t, detail(['Ученик']), '/42');
  p.document.defaultView.navigator.clipboard.writeText = async () => { throw Error('Запрещено'); };
  assert.equal(await p.click(), 'Не удалось скопировать');
});

test('Поиск ждёт загрузки таблицы и отправляет ровно один ответ', async t => {
  const html = detail([]).replace('Начать урок', 'Прогресс урока');
  const p = page(t, html, '/42?tab=plan#kvant-copy-helper');
  assert.equal(p.document.querySelector('.kvant-copy-button'), null);
  const tbody = p.document.querySelector('tbody');
  tbody.innerHTML = '<tr><td>1</td><td>Иван Тестов</td></tr>';
  await setImmediate();
  tbody.replaceChildren();
  await setImmediate();
  assert.equal(p.requests.length, 1);
  assert.equal(p.requests[0].reply.text, 'Иван Тестов / Урок: (2 из 5) Тема');
});

test('Несколько учеников в фоновой вкладке — окончательный ответ без имени', async t => {
  const p = page(t, detail(['Первый', 'Второй']), '/42#kvant-copy-helper');
  assert.equal(p.requests.length, 1);
  assert.equal(p.requests[0].reply.message, 'Несколько учеников. Скопируйте вручную');
  assert.deepEqual(p.copied, []);
});

test('Посторонняя ссылка на домашнее задание не открывается', async t => {
  const p = page(t, card('Прошедшее занятие', '',
    '<a href="https://example.org/admin/teacher-study/42">Домашнее задание</a>'));
  await p.click();
  assert.equal(p.requests.length, 0);
  assert.deepEqual(p.copied, ['Урок: (1 из 2) Тест']);
});

test('Несколько занятий на странице копируются независимо', async t => {
  const p = page(t, '');
  p.document.body.innerHTML = ['А', 'Б'].map(group =>
    `<div class="block block-themed">${card('Прошедшее занятие', group, homework)}</div>`
  ).join('');
  await setImmediate();
  for (const button of p.document.querySelectorAll('.kvant-copy-button')) button.click();
  await setImmediate();
  assert.deepEqual(p.copied, ['А / Урок: (1 из 2) Тест', 'Б / Урок: (1 из 2) Тест']);
});

test('На идущем уроке копирование доступно перед видеосвязью', async t => {
  const actions = '<a href="#"><i></i>Начать видеосвязь</a><button>Завершить урок</button>';
  const p = page(t, detail(['Ученик']).replace('<button>Начать урок</button>', actions), '/42');
  const wrapper = p.document.querySelector('.kvant-copy-wrap');
  assert.equal(wrapper?.nextElementSibling.textContent, 'Начать видеосвязь');
  await p.click();
  assert.deepEqual(p.copied, ['Ученик / Урок: (2 из 5) Тема']);
});

test('После начала урока без видеосвязи кнопка появляется перед завершением', async t => {
  const p = page(t, detail(['Ученик']), '/42');
  assert.equal(p.document.querySelectorAll('.kvant-copy-button').length, 1);
  p.document.querySelector('.nav-tabs').innerHTML = '<button>Завершить урок</button>';
  await setImmediate();
  const wrapper = p.document.querySelector('.kvant-copy-wrap');
  assert.equal(wrapper?.nextElementSibling.textContent, 'Завершить урок');
  assert.equal(await p.click(), 'Скопировано!');
});
