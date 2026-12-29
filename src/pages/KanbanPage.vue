<script setup>
import {
  ref,
  computed,
  onMounted,
  onUnmounted,
} from 'vue';

import {
  readBoard,
  enqueue,
  acceptServer,
} from '../services/boardDb.js';

import { isStatusConflict } from '../services/statusConflict.js';
import { syncBoard } from '../services/syncBoard.js';
import { session } from '../services/secureApi.js';

const props = defineProps({
  owner: {
    type: String,
    required: true,
  },
});

const columns = [
  { id: 'todo', title: 'Нові' },
  { id: 'in_progress', title: 'У роботі' },
  { id: 'done', title: 'Виконано' },
];

const cards = ref([]);
const pending = ref([]);
const online = ref(navigator.onLine);
const syncing = ref(false);
const error = ref('');

let active = true;

const conflictCount = computed(() =>
  pending.value.filter(isStatusConflict).length
);

const issues = computed(() =>
  pending.value.filter(edit => edit.issue)
);

const visibleCards = computed(() =>
  cards.value.map(card => {
    const edit = pending.value.find(
      item => item.taskId === card.id
    );

    return {
      ...card,
      status: edit && !edit.issue
        ? edit.status
        : card.status,
      waiting: Boolean(edit && !edit.issue),
      blocked: Boolean(edit),
    };
  })
);

function statusName(status) {
  return columns.find(
    column => column.id === status
  )?.title ?? status;
}

function columnCards(status) {
  return visibleCards.value.filter(
    card => card.status === status
  );
}

async function refresh() {
  const result = await readBoard(props.owner);

  if (!active) return;

  cards.value = result.cards;
  pending.value = result.pending;
}

async function synchronize() {
  if (
    !active ||
    syncing.value ||
    !navigator.onLine
  ) return;

  const token = session.get();

  if (!token) return;

  syncing.value = true;
  error.value = '';

  try {
    await syncBoard(props.owner, token);
  } catch (e) {
    if (e.status === 401) return;

    error.value = e instanceof TypeError
      ? 'Немає зв’язку із сервером. Зміни залишилися в черзі.'
      : e.message;
  } finally {
    try {
      await refresh();
    } catch (e) {
      error.value = e.message;
    }

    syncing.value = false;
  }
}

async function changeStatus(card, status) {
  if (
    card.blocked ||
    card.status === status ||
    syncing.value
  ) return;

  try {
    error.value = '';

    await enqueue(props.owner, card, status);
    await refresh();

    if (navigator.onLine) {
      await synchronize();
    }
  } catch (e) {
    error.value = e.message;
    await refresh();
  }
}

async function resolveIssue(edit) {
  try {
    await acceptServer(props.owner, edit);
    await refresh();

    if (navigator.onLine) {
      await synchronize();
    }
  } catch (e) {
    error.value = e.message;
  }
}

function handleOnline() {
  online.value = true;
  synchronize();
}

function handleOffline() {
  online.value = false;
}

onMounted(async () => {
  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  try {
    await refresh();
    await synchronize();
  } catch (e) {
    error.value = e.message;
  }
});

onUnmounted(() => {
  active = false;
  window.removeEventListener('online', handleOnline);
  window.removeEventListener('offline', handleOffline);
});
</script>

<template>
  <div class="kanban-board">
    <div class="board-header">
      <h2>Kanban-дошка</h2>

      <div class="board-info">
        <span
          :class="online ? 'online' : 'offline'"
        >
          {{ online ? 'Онлайн' : 'Офлайн' }}
        </span>

        <span>
          У черзі: {{ pending.length }}
        </span>

        <span aria-live="polite">Конфліктів: {{ conflictCount }}</span>

        <button
          class="sync-button"
          :disabled="!online || syncing"
          @click="synchronize"
        >
          {{ syncing
            ? 'Синхронізація…'
            : 'Синхронізувати' }}
        </button>
      </div>
    </div>

    <div v-if="error" class="error-message">
      {{ error }}
    </div>

    <div
      v-for="edit in issues"
      :key="edit.key"
      class="conflict"
    >
      <strong>{{ edit.title }}</strong>

      <p>{{ edit.issue }}</p>

      <p>
        Ваш вибір: {{ statusName(edit.status) }}
      </p>

      <button
        class="resolve-button"
        :disabled="syncing"
        @click="resolveIssue(edit)"
      >
        Прийняти стан сервера
      </button>
    </div>

    <div class="columns">
      <div
        v-for="column in columns"
        :key="column.id"
        class="column"
      >
        <h3>
          {{ column.title }}
          ({{ columnCards(column.id).length }})
        </h3>

        <div
          v-if="!columnCards(column.id).length"
          class="empty"
        >
          Немає завдань
        </div>

        <div
          v-for="card in columnCards(column.id)"
          :key="card.id"
          class="task-card"
        >
          <strong>{{ card.title }}</strong>

          <p class="version">
            Версія: {{ card.status_version }}
          </p>

          <div
            v-if="card.waiting"
            class="waiting"
          >
            Очікує
          </div>

          <label>
            Статус

            <select
              :value="card.status"
              :disabled="card.blocked || syncing"
              @change="changeStatus(
                card,
                $event.target.value
              )"
            >
              <option
                v-for="item in columns"
                :key="item.id"
                :value="item.id"
              >
                {{ item.title }}
              </option>
            </select>
          </label>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.kanban-board {
  padding: 16px;
  color: #1f2937;
  max-width: 1200px;
  margin: 0 auto;
}

.board-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 20px;
}

.board-header h2 {
  margin: 0;
  font-size: 22px;
}

.board-info {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
}

.online {
  color: #15803d;
  font-weight: 600;
}

.offline {
  color: #dc2626;
  font-weight: 600;
}

.sync-button,
.resolve-button {
  background: #2563eb;
  color: white;
  border: none;
  border-radius: 6px;
  padding: 10px 16px;
  cursor: pointer;
  font-size: 14px;
}

button:disabled {
  opacity: 0.5;
  cursor: default;
}

.columns {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.column {
  background: #edf1f7;
  border: 1px solid #dbe2ec;
  border-radius: 10px;
  padding: 12px;
  min-height: 250px;
}

.column h3 {
  margin: 0 0 16px;
  font-size: 17px;
}

.task-card {
  background: white;
  border: 1px solid #dce3ed;
  border-radius: 8px;
  padding: 14px;
  margin-bottom: 12px;
  overflow-wrap: anywhere;
}

.task-card strong {
  font-size: 16px;
}

.version {
  font-size: 13px;
  color: #64748b;
}

.task-card select {
  display: block;
  width: 100%;
  padding: 9px;
  border: 1px solid #cbd5e1;
  border-radius: 5px;
  margin-top: 6px;
  background: white;
  color: #1f2937;
  font-size: 14px;
}

.waiting {
  color: #92400e;
  background: #fef3c7;
  padding: 6px;
  border-radius: 5px;
  margin-bottom: 12px;
  font-weight: 600;
}

.conflict {
  background: #fff7ed;
  border: 1px solid #fdba74;
  padding: 14px;
  margin-bottom: 16px;
  border-radius: 8px;
}

.error-message {
  color: #b91c1c;
  background: #fee2e2;
  padding: 12px;
  margin-bottom: 14px;
  border-radius: 6px;
}

.empty {
  text-align: center;
  padding: 20px 0;
  color: #64748b;
}

@media (max-width: 700px) {
  .columns {
    grid-template-columns: 1fr;
  }

  .column {
    min-height: 120px;
  }
}
</style>
