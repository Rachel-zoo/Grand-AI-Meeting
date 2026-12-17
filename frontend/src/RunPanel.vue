<script setup lang="ts">
import { ref, watch } from 'vue'
import { request, message } from './api'
const props = defineProps<{ run: string }>()
interface Run { run_id: string; status: string; output: string; steps: number; tokens: number }
interface Detail extends Run {
  input: string; error: string; stop_reason: string; plan_json?: string; context_report_json?: string
  step_detail: { step_index: number; action: string; observation: string; status: string; duration_ms: number; error: string }[]
}
interface Confirmation { id: number; question: string; key: string; value: string }
const history = ref<Run[]>([])
const detail = ref<Detail>()
const items = ref<Confirmation[]>([])
const error = ref('')
const page = ref(1)
const total = ref(0)
let version = 0
async function show(id: string) {
  const current = ++version
  error.value = ''
  try {
    const result = await request<Detail>('/agent/runs/' + encodeURIComponent(id))
    if (current === version) detail.value = result
  } catch (e) { error.value = message(e) }
}
async function refresh(target = 1) {
  error.value = ''
  try {
    const result = await request<{ data: Run[]; total: number }>('/agent/runs?page=' + target + '&size=5')
    page.value = target
    total.value = result.total
    history.value = result.data || []
    items.value = await request<Confirmation[]>('/agent/memory/confirmations') || []
  } catch (e) { error.value = message(e) }
}
async function resolve(id: number, action: string) {
  try {
    await request('/agent/memory/confirmations/' + id + '/resolve', 'POST', { action })
    await refresh(page.value)
  } catch (e) { error.value = message(e) }
}
function pretty(text: string) {
  try { return JSON.stringify(JSON.parse(text), null, 2) } catch { return text }
}
watch(() => props.run, id => {
  detail.value = undefined
  version++
  void refresh()
  if (id) void show(id)
}, { immediate: true })
</script>
<template>
  <div class="page-grid extra">
    <section class="panel">
      <div class="field-heading"><h2>运行记录</h2><button class="text-button" @click="refresh(page)">刷新记录</button></div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="!history.length" class="muted">执行自主任务后，可在这里查看步骤和用量。</p>
      <button v-for="item in history" :key="item.run_id" class="session-item" :aria-pressed="detail?.run_id === item.run_id" @click="show(item.run_id)">
        {{ item.output?.slice(0, 68) || item.run_id }} <small>{{ item.status }} · {{ item.steps }} 步 · {{ item.tokens }} tokens</small>
      </button>
      <div v-if="total > 5" class="actions">
        <button class="secondary" :disabled="page === 1" @click="refresh(page - 1)">上一页</button>
        <button class="secondary" :disabled="page * 5 >= total" @click="refresh(page + 1)">下一页</button>
      </div>
      <article v-if="detail" class="extra">
        <h3>执行详情</h3>
        <p class="preserve">{{ detail.input }}</p>
        <p class="preserve">{{ detail.output || detail.error }}</p>
        <small>{{ detail.stop_reason }}</small>
        <details v-for="step in detail.step_detail" :key="step.step_index">
          <summary>步骤 {{ step.step_index }} · {{ step.action || '模型响应' }} · {{ step.status }} · {{ step.duration_ms }} ms</summary>
          <p class="preserve">{{ step.error || step.observation || '无附加结果' }}</p>
        </details>
        <details v-if="detail.plan_json"><summary>任务计划</summary><pre>{{ pretty(detail.plan_json) }}</pre></details>
        <details v-if="detail.context_report_json"><summary>上下文用量</summary><pre>{{ pretty(detail.context_report_json) }}</pre></details>
      </article>
    </section>
    <aside class="side-panel">
      <h2>画像确认</h2>
      <p v-if="!items.length" class="muted">暂无待确认的记忆。</p>
      <article v-for="item in items" :key="item.id">
        <p>{{ item.question }} {{ item.key }} · {{ item.value }}</p>
        <button class="primary" @click="resolve(item.id, 'confirm')">确认</button>
        <button class="text-button" @click="resolve(item.id, 'reject')">拒绝</button>
      </article>
    </aside>
  </div>
</template>
