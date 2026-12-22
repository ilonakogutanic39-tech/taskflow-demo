
<script setup>
import { onMounted, onUnmounted, ref } from 'vue';
import routes from './routes.js';
import { useAuthStore } from './store/auth.js';
import AuthPage from './pages/AuthPage.vue';
import SecureWorkspace from './pages/SecureWorkspace.vue';

const auth = useAuthStore();
const error = ref('');

const f7params = {
  name: 'TaskFlow',
  id: 'com.taskflow.app',
  theme: 'auto',
  routes,
};

function unauthorized() {
  auth.sessionExpired();
}

onMounted(async () => {
  window.addEventListener('taskflow:unauthorized', unauthorized);

  try {
    await auth.restore();
  } catch (e) {
    error.value = e.message;
  }
});

onUnmounted(() => {
  window.removeEventListener('taskflow:unauthorized', unauthorized);
});
</script>

<template>
  <f7-app v-bind="f7params">
    <f7-view main :router="false" class="safe-areas">
      <f7-page>
        <f7-navbar title="TaskFlow" />

        <f7-block v-if="!auth.ready">
          Перевірка сесії…
        </f7-block>

        <f7-block v-else-if="error">
          {{ error }}
          Оновіть сторінку після відновлення мережі.
        </f7-block>

        <SecureWorkspace
          v-else-if="auth.authenticated"
          :key="auth.user.id"
        />

        <AuthPage v-else />
      </f7-page>
    </f7-view>
  </f7-app>
</template>
