<script setup lang="ts">
import Icon from './Icon.vue'
import Waves from './Waves.vue'
import { onMounted, ref } from 'vue'
import { api, message, request, type Report, type Session } from './api'

const archived = ref(false)
const rows = ref<Session[]>([])
async function reports(next: number) {
  const result = await request<{data: (Report & {session_id:string})[] | null; total:number}>(
    '/interview/interview/records?page=' + next + '&size=' + pageSize)
  return {
    total: result.total,
    data: (result.data || []).map(item => ({
      session_id: item.session_id, title: item.question || '面试报告', status: 0,
      message_cnt: 0, updated_time: '汇总分 ' + item.score
    }))
  }
}
function switchList(showReports:boolean) {
  archived.value = showReports
  page.value = 1
  void load()
}
const page = ref(1)
const total = ref(0)
const pageSize = 10
const busy = ref(true)
const error = ref('')
async function load(next = page.value) {
  busy.value = true
  error.value = ''
  try {
    const result = archived.value ? await reports(next) : await api.history(next, pageSize)
    rows.value = result.data ?? []
    total.value = result.total
    page.value = next
  } catch (cause) {
    error.value = message(cause)
  } finally {
    busy.value = false
  }
}
onMounted(() => load())
</script>

<template>
  <div class="page-heading">
    <p class="eyebrow">练习记录</p>
    <h1>历史练习</h1>
    <p class="lead">继续之前的练习，或回顾已结束的会话。</p>
  </div>
  <div class="segment">
    <button :aria-pressed="!archived" :disabled="busy" @click="switchList(false)">全部练习</button>
    <button :aria-pressed="archived" :disabled="busy" @click="switchList(true)">已保存报告</button>
  </div>
  <section class="panel history-panel">
    <p v-if="busy" class="muted" role="status">正在加载练习记录…</p>
    <template v-else-if="error">
      <p class="error" role="alert">{{ error }}</p>
      <button class="secondary" @click="load()">重试</button>
    </template>
    <template v-else-if="rows.length">
      <ul class="history-list">
        <li v-for="item in rows" :key="item.session_id">
          <span class="record-icon" :class="{finished: !item.status}"><Icon name="book"/></span>
          <div>
            <strong>{{ item.title || '模拟面试' }}</strong>
            <p class="muted">{{ item.updated_time }} · {{ archived ? '已归档' : item.status === 0 ? '已结束' : '可继续' }}</p>
          </div>
          <RouterLink class="secondary" :to="(item.status === 0 ? '/review/' : '/practice/') + encodeURIComponent(item.session_id)">
            {{ item.status === 0 ? '查看复盘' : '继续练习' }}
          </RouterLink>
        </li>
      </ul>
      <div v-if="total > pageSize" class="actions pagination">
        <button class="secondary" :disabled="page <= 1" @click="load(page - 1)">上一页</button>
        <span>第 {{ page }} 页</span>
        <button class="secondary" :disabled="page * pageSize >= total" @click="load(page + 1)">下一页</button>
      </div>
    </template>
    <div v-else class="history-empty">
      <Waves/>
      <span class="record-icon"><Icon name="book"/></span>
      <p>{{ archived ? '暂无已保存的报告。' : '还没有练习记录。' }}</p>
      <RouterLink v-if="!archived" class="primary" to="/prepare">开始第一次练习</RouterLink>
      <button v-else class="secondary" @click="switchList(false)">返回练习列表</button>
    </div>
  </section>
</template>
