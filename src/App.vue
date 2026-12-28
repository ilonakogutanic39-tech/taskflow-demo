<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue';
import routes from './routes.js';
import { useAuthStore } from './store/auth.js';
import AuthPage from './pages/AuthPage.vue';
import SecureWorkspace from './pages/SecureWorkspace.vue';
import KanbanPage from './pages/KanbanPage.vue';

const auth = useAuthStore();

const error = ref('');
const checking = ref(true);
const section = ref('board');

const f7params = {
  name: 'TaskFlow',
  id: 'com.taskflow.app',
  theme: 'auto',
  routes,
};

function unauthorized() {
  auth.sessionExpired();
  section.value = 'board';
}

async function restoreSession() {
  checking.value = true;
  error.value = '';

  try {
    await auth.restore();
  } catch (e) {
    error.value =
      'Не вдалося перевірити сесію. Перевірте підключення до мережі.';
  } finally {
    checking.value = false;
  }
}

watch(
  () => auth.user?.id,
  () => {
    section.value = 'board';
  }
);

onMounted(async () => {
  window.addEventListener(
    'taskflow:unauthorized',
    unauthorized
  );

  await restoreSession();
});

onUnmounted(() => {
  window.removeEventListener(
    'taskflow:unauthorized',
    unauthorized
  );
});
</script>

<template>
  <f7-app v-bind="f7params">
    <f7-view
      main
      :router="false"
      class="safe-areas"
    >
      <f7-page>
        <f7-navbar title="TaskFlow" />

        <f7-block v-if="checking || !auth.ready">
          Перевірка сесії…
        </f7-block>

        <f7-block v-else-if="error">
          <p>{{ error }}</p>

          <f7-button
            fill
            @click="restoreSession"
          >
            Повторити
          </f7-button>
        </f7-block>

        <template v-else-if="auth.authenticated">
          <f7-block>
            <f7-segmented strong>
              <f7-button
                :active="section === 'board'"
                @click="section = 'board'"
              >
                Kanban-дошка
              </f7-button>

              <f7-button
                :active="section === 'workspace'"
                @click="section = 'workspace'"
              >
                Завдання і проєкти
              </f7-button>
            </f7-segmented>
          </f7-block>

          <KanbanPage
            v-if="section === 'board'"
            :key="auth.user.id"
            :owner="auth.user.id"
          />

          <SecureWorkspace
            v-else
            :key="auth.user.id"
          />
        </template>

        <AuthPage v-else />
      </f7-page>
    </f7-view>
  </f7-app>
</template>
