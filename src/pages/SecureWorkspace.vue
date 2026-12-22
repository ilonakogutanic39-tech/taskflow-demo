
<script setup>
import { onMounted, ref } from 'vue';
import { api } from '../services/secureApi.js';
import { useAuthStore } from '../store/auth.js';

const auth = useAuthStore();

const kind = ref('tasks');
const rows = ref([]);
const projects = ref([]);
const editingId = ref(null);

const title = ref('');
const description = ref('');
const status = ref('todo');
const priority = ref('medium');
const projectId = ref('');
const dueDate = ref('');

const error = ref('');
const busy = ref(false);

function resetForm() {
  editingId.value = null;
  title.value = '';
  description.value = '';
  status.value = 'todo';
  priority.value = 'medium';
  projectId.value = '';
  dueDate.value = '';
}

async function load() {
  projects.value = await api('/projects');

  if (kind.value === 'projects') {
    rows.value = projects.value;
  } else {
    rows.value = await api('/tasks');
  }
}

async function run(action) {
  if (busy.value) return;

  busy.value = true;
  error.value = '';

  try {
    await action();
  } catch (e) {
    error.value = e.message || 'Помилка запиту';
  } finally {
    busy.value = false;
  }
}

function switchKind() {
  resetForm();
  rows.value = [];
  run(load);
}

function edit(row) {
  editingId.value = row.id;
  title.value = row.title ?? row.name ?? '';
  description.value = row.description ?? '';
  status.value = row.status ?? 'todo';
  priority.value = row.priority ?? 'medium';
  projectId.value = row.projectId ?? '';
  dueDate.value = row.dueDate ?? '';
}

function save() {
  return run(async () => {
    let data;

    if (kind.value === 'projects') {
      data = {
        name: title.value,
        description: description.value,
      };
    } else {
      data = {
        title: title.value,
        description: description.value,
        status: status.value,
        priority: priority.value,
        projectId: projectId.value || null,
        dueDate: dueDate.value || null,
      };
    }

    const path = `/${kind.value}`;

    if (editingId.value === null) {
      await api(path, 'POST', data);
    } else {
      await api(`${path}/${editingId.value}`, 'PUT', data);
    }

    resetForm();
    await load();
  });
}

function remove(id) {
  return run(async () => {
    await api(`/${kind.value}/${id}`, 'DELETE');
    resetForm();
    await load();
  });
}

function logout() {
  return run(async () => {
    await auth.logout();
    rows.value = [];
    projects.value = [];
    resetForm();
  });
}

function projectName(id) {
  if (!id) return 'Без проєкту';

  return (
    projects.value.find((project) => project.id === id)?.name ??
    'Невідомий проєкт'
  );
}

onMounted(() => {
  run(load);
});
</script>

<template>
  <f7-block-title>Приватний робочий простір</f7-block-title>

  <f7-block strong>
    <p>
      Користувач:
      <b>{{ auth.user?.email }}</b>
    </p>

    <f7-button
      outline
      color="red"
      :disabled="busy"
      @click="logout"
    >
      Вийти
    </f7-button>
  </f7-block>

  <f7-block strong>
    <label>
      Розділ

      <select
        v-model="kind"
        :disabled="busy"
        @change="switchKind"
      >
        <option value="tasks">Завдання</option>
        <option value="projects">Проєкти</option>
      </select>
    </label>

    <form @submit.prevent="save">
      <fieldset :disabled="busy">
        <p>
          <label>
            Назва
            <input
              v-model="title"
              required
              maxlength="120"
            />
          </label>
        </p>

        <p v-if="kind === 'tasks'">
          <label>
            Опис
            <textarea
              v-model="description"
              maxlength="2000"
            ></textarea>
          </label>
        </p>

        <p v-else>
          <label>
            Опис проєкту
            <textarea
              v-model="description"
              maxlength="2000"
            ></textarea>
          </label>
        </p>

        <template v-if="kind === 'tasks'">
          <p>
            <label>
              Статус
              <select v-model="status">
                <option value="todo">Нове</option>
                <option value="in_progress">У процесі</option>
                <option value="done">Виконано</option>
              </select>
            </label>
          </p>

          <p>
            <label>
              Пріоритет
              <select v-model="priority">
                <option value="low">Низький</option>
                <option value="medium">Середній</option>
                <option value="high">Високий</option>
              </select>
            </label>
          </p>

          <p>
            <label>
              Проєкт
              <select v-model="projectId">
                <option value="">Без проєкту</option>

                <option
                  v-for="project in projects"
                  :key="project.id"
                  :value="project.id"
                >
                  {{ project.name }}
                </option>
              </select>
            </label>
          </p>

          <p>
            <label>
              Дедлайн
              <input
                v-model="dueDate"
                type="date"
              />
            </label>
          </p>
        </template>

        <button
          class="button button-fill"
          type="submit"
        >
          {{ editingId === null ? 'Створити' : 'Зберегти' }}
        </button>

        <button
          class="button"
          type="button"
          @click="resetForm"
        >
          Скасувати
        </button>
      </fieldset>
    </form>

    <p v-if="error" class="error-message" role="alert">
      {{ error }}
    </p>

    <p v-if="!busy && !rows.length && !error">
      Немає записів
    </p>

    <f7-button
      outline
      :disabled="busy"
      @click="run(load)"
    >
      Оновити дані
    </f7-button>
  </f7-block>

  <f7-block-title>
    {{ kind === 'tasks' ? 'Мої завдання' : 'Мої проєкти' }}
  </f7-block-title>

  <f7-list strong inset>
    <f7-list-item
      v-for="row in rows"
      :key="row.id"
      :title="row.title ?? row.name"
    >
      <div slot="text">
        <div v-if="row.description">
          {{ row.description }}
        </div>

        <template v-if="kind === 'tasks'">
          <div>Статус: {{ row.status }}</div>
          <div>Пріоритет: {{ row.priority }}</div>
          <div>Проєкт: {{ projectName(row.projectId) }}</div>

          <div v-if="row.dueDate">
            Дедлайн: {{ row.dueDate }}
          </div>
        </template>

        <div class="record-actions">
          <button
            class="button button-small"
            :disabled="busy"
            @click="edit(row)"
          >
            Редагувати
          </button>

          <button
            class="button button-small color-red"
            :disabled="busy"
            @click="remove(row.id)"
          >
            Видалити
          </button>
        </div>
      </div>
    </f7-list-item>
  </f7-list>
</template>

<style scoped>
input,
select,
textarea {
  display: block;
  width: 100%;
  padding: 10px;
  margin-top: 6px;
  border: 1px solid #999;
  border-radius: 6px;
  box-sizing: border-box;
  background: var(--f7-input-bg-color, #fff);
  color: var(--f7-text-color);
}

textarea {
  min-height: 75px;
  resize: vertical;
}

fieldset {
  border: none;
  padding: 0;
  margin: 0;
}

fieldset .button {
  margin-top: 12px;
}

.record-actions {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}

.error-message {
  color: #c62828;
}
</style>
