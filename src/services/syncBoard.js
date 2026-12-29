import { readBoard, settle } from './boardDb.js';
import { api } from './secureApi.js';

export async function syncBoard(owner, token) {
  if (!owner || !token) {
    throw new Error('Потрібно увійти в обліковий запис.');
  }

  await navigator.locks.request(
    `taskflow-board-${owner}`,
    async () => {
      const { pending } = await readBoard(owner);
      const decisions = [];

      for (const edit of pending) {
        if (edit.issue) continue;

        try {
          await api(
            `/tasks/${edit.taskId}/status`,
            'PATCH',
            {
              status: edit.status,
              version: edit.version,
            },
            token
          );

          decisions.push({ edit });
        } catch (error) {
          if (![404, 409].includes(error.status)) {
            throw error;
          }

          decisions.push({
            edit,
            issueStatus: error.status,
            issue: error.status === 409
              ? 'Статус змінився в іншій вкладці.'
              : 'Завдання більше недоступне.',
          });
        }
      }

      const rows = await api(
        '/tasks',
        'GET',
        undefined,
        token
      );

      const cards = rows.map(
        ({ id, title, status, status_version }) => ({
          id,
          title,
          status,
          status_version,
        })
      );

      await settle(owner, decisions, cards);
    }
  );
}
