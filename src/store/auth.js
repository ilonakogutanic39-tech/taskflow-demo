
import { defineStore } from 'pinia';
import { api, session } from '../services/secureApi.js';

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null,
    ready: false,
    sessionMessage: '',
  }),

  getters: {
    authenticated: (state) => Boolean(state.user),
  },

  actions: {
    reset() {
      session.clear();
      this.user = null;
    },

    sessionExpired() {
      const hadSession = Boolean(this.user || session.get());
      this.reset();

      if (hadSession) {
        this.sessionMessage =
          'Термін дії сесії завершився. Увійдіть повторно.';
      }
    },

    async restore() {
      const hadToken = Boolean(session.get());

      try {
        if (hadToken) {
          this.user = await api('/auth/me');
        }
      } catch (error) {
        if (error.status === 401) {
          this.reset();
          this.sessionMessage =
            'Термін дії сесії завершився. Увійдіть повторно.';
        } else {
          throw error;
        }
      } finally {
        this.ready = true;
      }
    },

    async authenticate(mode, email, password) {
      const { token, user } = await api(
        `/auth/${mode}`,
        'POST',
        { email, password }
      );

      session.set(token);
      this.user = user;
      this.sessionMessage = '';
    },

    async logout() {
      try {
        await api('/auth/logout', 'POST');
      } catch (error) {
        if (error.status !== 401) {
          throw error;
        }
      }

      this.reset();
      this.sessionMessage = '';
    },
  },
});
