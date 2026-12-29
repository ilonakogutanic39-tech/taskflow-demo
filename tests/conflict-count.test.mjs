import test from 'node:test';
import assert from 'node:assert/strict';
import { isStatusConflict } from '../src/services/statusConflict.js';

const legacy = 'Статус змінився в іншій вкладці.';

test('Числовий код 409 визначає конфлікт незалежно від тексту', () => {
  assert.equal(isStatusConflict({ issueStatus: 409, issue: 'Інший текст' }), true);
  assert.equal(isStatusConflict({ issueStatus: '409' }), false);
});

test('Код 404 і зміни без відповіді сервера не є конфліктами', () => {
  assert.equal(isStatusConflict({ issueStatus: 404, issue: legacy }), false);
  assert.equal(isStatusConflict({ issue: null }), false);
  assert.equal(isStatusConflict({ issueStatus: null, issue: legacy }), false);
});

test('Старі записи без коду перевіряються за точним повідомленням', () => {
  assert.equal(isStatusConflict({ issue: legacy }), true);
  assert.equal(isStatusConflict({ issue: 'Завдання більше недоступне.' }), false);
  assert.equal(isStatusConflict({ issue: legacy + ' ' }), false);
});

test('Після кожного рішення кількість конфліктів зменшується на один', () => {
  let pending = [
    { taskId: 'a', issueStatus: 409 },
    { taskId: 'b', issue: legacy },
    { taskId: 'c', issueStatus: 404 },
  ];
  const count = () => pending.filter(isStatusConflict).length;
  assert.equal(count(), 2);
  pending = pending.filter(edit => edit.taskId !== 'a');
  assert.equal(count(), 1);
  pending = pending.filter(edit => edit.taskId !== 'b');
  assert.equal(count(), 0);
  assert.equal(pending.length, 1);
});
