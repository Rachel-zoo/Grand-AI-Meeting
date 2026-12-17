import { createApp, watch } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import { account } from './api'
import App from './App.vue'
import AccountView from './AccountView.vue'
import PrepareView from './PrepareView.vue'
import PracticeView from './PracticeView.vue'
import HistoryView from './HistoryView.vue'
import ReviewView from './ReviewView.vue'
import './style.css'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/desk', component: () => import('./DeskView.vue') },
    { path: '/agent', component: () => import('./ChatView.vue'), props: { agent: true } },
    { path: '/chat', component: () => import('./ChatView.vue') },
    { path: '/settings', component: () => import('./SettingsView.vue') },
    { path: '/', redirect: '/desk' },
    { path: '/account', component: AccountView },
    { path: '/prepare/:id?', component: PrepareView, props: true },
    { path: '/practice/:id', component: PracticeView, props: true },
    { path: '/history', component: HistoryView },
    { path: '/review/:id', component: ReviewView, props: true },
    { path: '/:pathMatch(.*)*', redirect: '/desk' },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach(to => {
  if (to.path !== '/account' && !account.value) return { path: '/account', query: { next: to.fullPath } }
  if (to.path === '/account' && account.value) return '/desk'
})
watch(account, value => {
  if (!value && router.currentRoute.value.path !== '/account') {
    void router.replace({ path: '/account', query: { next: router.currentRoute.value.fullPath } })
  }
})
createApp(App).use(router).mount('#app')
