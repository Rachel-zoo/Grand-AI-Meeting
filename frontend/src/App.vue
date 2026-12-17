<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { account, request, setAccount } from './api'
import Icon from './Icon.vue'
import Notes from './Notes.vue'
const notebook = ref<InstanceType<typeof Notes>>()
const pages = [
  ['/desk','练习桌','笔记 统计'], ['/prepare','开始练习','简历 PDF'], ['/history','历史练习','复盘 报告 雷达图'],
  ['/agent','Agent 工作台','任务 智能体'], ['/chat','AI 聊天','对话'], ['/settings','设置与管理','模型 个人资料 账号']
]
const router = useRouter()
const query = ref('')
const matches = computed(() => pages.filter(item => item.join(' ').toLowerCase().includes(query.value.trim().toLowerCase())))
function search() {
  if (matches.value.length) {
    void router.push(matches.value[0]![0]!)
    query.value = ''
  }
}
const workspace = ref<HTMLElement>()
watch(router.currentRoute, () => {
  query.value = ''
  workspace.value?.scrollTo(0, 0)
}, { flush: 'post' })
async function logout() {
  try { await request('/users/logout', 'POST') } catch { /* allow offline logout */ }
  setAccount(null)
}
const fixturePreview = import.meta.env.VITE_MODEL_FIXTURE === '1'
</script>
<template>
  <header class="header-inner">
    <RouterLink class="brand" to="/" aria-label="面试练习室首页">
      <svg width="28" height="30" viewBox="0 0 28 30" aria-hidden="true"><path fill="#da7953" d="M3 26V12Q3 2 16 2h10Q24 24 8 25L6 29Z"/><path d="M6 27Q10 13 21 6M11 17h8M14 13V8" fill="none" stroke="#fff" stroke-width="1.7"/></svg>
      AI-MEETING
    </RouterLink>
    <template v-if="account">
      <nav aria-label="主导航">
        <RouterLink v-for="[path,label] in pages" :key="path" :to="path!">{{ label }}</RouterLink>
      </nav>
      <div class="utilities">
        <form class="finder" role="search" @submit.prevent="search" @keydown.esc="query=''">
          <input v-model="query" aria-label="搜索功能" placeholder="查找功能…" type="search">
          <button aria-label="搜索"><Icon name="search"/></button>
          <div v-if="query" class="results">
            <RouterLink v-for="[path,label] in matches" :key="path" :to="path!" @click="query=''">{{ label }}</RouterLink>
            <span v-if="!matches.length">没有匹配的功能</span>
          </div>
        </form>
        <button class="round" aria-label="新建笔记" title="新建笔记" @click="notebook?.show(-1, $route.path === '/agent' ? '智能体任务' : $route.path === '/chat' ? '自由对话' : $route.path.startsWith('/review/') ? '面试复盘' : '模拟面试')"><Icon name="edit"/></button>
        <button class="round" aria-label="退出登录" title="退出登录" @click="logout"><Icon name="exit"/></button>
        <RouterLink class="avatar" :title="account.username" aria-label="账号设置" to="/settings">{{ account.username.slice(0,2).toUpperCase() }}</RouterLink>
      </div>
    </template>
  </header>
  <main ref="workspace" class="workspace">
    <RouterView v-slot="{ Component, route }">
      <Notes v-if="account && route.path !== '/account'" ref="notebook" :key="account.username">
        <component :is="Component" :key="route.path" />
      </Notes>
      <component v-else-if="route.path === '/account'" :is="Component"/>
    </RouterView>
  </main>
  <small v-if="fixturePreview" class="fixture">本地验收预览 · 默认模型使用预设响应</small>
</template>
