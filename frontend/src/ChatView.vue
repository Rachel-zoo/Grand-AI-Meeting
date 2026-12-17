<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { message, request, type Session } from './api'
import { stream, type StreamData } from './stream'
import RunPanel from './RunPanel.vue'

const props = defineProps<{ agent?: boolean }>()
type Choice = { id: number; name: string }
type Conversation = Session & { ai_id?: number; agent_id?: number; run_model_id?: number | null }
type ChatLine = { role: string; content: string }
const base = props.agent ? '/agents' : '/ai'
const list = base + '/conversations'
const rows = ref<Conversation[]>([])
const total = ref(0)
const page = ref(1)
const selected = ref<Conversation>()
const models = ref<Choice[]>([])
const agents = ref<Choice[]>([])
const model = ref(0)
const config = ref(0)
const lines = ref<ChatLine[]>([])
const feed = ref<HTMLElement>()
watch(() => lines.value.at(-1)?.content, () => {
  if (feed.value) feed.value.scrollTop = feed.value.scrollHeight
}, {flush:'post'})
const input = ref('')
const error = ref('')
const progress = ref('')
const busy = ref(false)
const streaming = ref(true)
const attachment = ref('')
const run = ref('')
const legacy = computed(() => props.agent && config.value > 0)
let controller: AbortController | undefined
onUnmounted(() => controller?.abort())

async function guard(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try { await action() }
  catch (cause) { error.value = controller?.signal.aborted ? '已停止接收，请从历史核对保存状态。' : message(cause) }
  finally { busy.value = false; progress.value = ''; controller = undefined }
}

async function history(target = 1) {
  const result = await request<{ data: Conversation[] | null; total: number }>(list + '?page=' + target + '&size=10')
  page.value = target
  rows.value = result.data || []
  total.value = result.total
}
function reset() {
  selected.value = undefined
  lines.value = []
  run.value = ''
  input.value = attachment.value = error.value = ''
  model.value = config.value = 0
}
async function open(item: Conversation) {
  const id = encodeURIComponent(item.session_id)
  const result = await request<ChatLine[] | null>(props.agent ? list + '/' + id + '/messages' : '/ai/history/' + id)
  reset()
  selected.value = item
  model.value = item.run_model_id ?? item.ai_id ?? 0
  if (props.agent && item.run_model_id === null) config.value = item.agent_id || 0
  lines.value = result || []
}
async function manage(action: 'end' | 'delete' | 'rename') {
  const current = selected.value!
  const path = list + '/' + encodeURIComponent(current.session_id)
  if (action === 'rename') {
    const title = prompt('会话名称', current.title)?.trim()
    if (!title) return
    await request(path + '?title=' + encodeURIComponent(title), 'PUT')
    current.title = title
  } else if (action === 'delete') {
    if (!confirm('确定删除此会话及消息？')) return
    await request(path, 'DELETE')
    reset()
  } else {
    await request(path + '/end', 'PUT')
    current.status = 0
  }
  await history()
}
async function upload(event: Event) {
  const field = event.target as HTMLInputElement
  const file = field.files?.[0]
  field.value = ''
  if (!file) return
  const data = new FormData()
  data.set('file', file)
  data.set('sessionId', selected.value?.session_id || '')
  data.set('bizType', 'agent')
  const asset = await request<{ filename: string; file_id: string; text?: string }>('/agents/files/upload', 'POST', data)
  const text = asset.text || (/\.(txt|md|json|csv)$/i.test(file.name) ? await file.text() : '')
  attachment.value = asset.filename + ' · 文件编号 ' + asset.file_id
  if (text) input.value += '\n' + text + '\n'
  else attachment.value += ' · 仅保存文件，未提取文本'
}

function accept(data: StreamData) {
  if (data.session_id && !selected.value) {
    selected.value = { session_id: data.session_id, status: 1, title: input.value.slice(0, 32), updated_time: '', message_cnt: 0 }
  }
  if (data.run_id) run.value = data.run_id
  if (data.output) lines.value.at(-1)!.content = data.output
  if (data.status === 'failed') throw new Error(data.error || '任务失败，请查看运行详情。')
}
async function send() {
  const content = input.value.trim()
  if (!content || selected.value?.status === 0) return
  const task = props.agent && !legacy.value
  if (!selected.value && !task) {
    const result = await request<{ session_id: string; title: string }>(legacy.value ? '/agents/sessions' : list, 'POST',
      legacy.value ? { agent_id: String(config.value), first_message: content } : { ai_id: model.value, first_message: content })
    selected.value = { ...result, status: 1, message_cnt: 0, updated_time: '' }
  }
  const id = selected.value?.session_id || ''
  const path = task ? '/agent/runs' : base + '/sessions/' + encodeURIComponent(id) + '/chat'
  const payload = task ? { session_id: id, input: content, agent_id: model.value } : { content }
  lines.value.push({ role: 'user', content }, { role: 'assistant', content: '' })
  run.value = ''
  progress.value = task ? '正在执行任务…' : '正在生成回复…'
  try {
    if (streaming.value || legacy.value) {
      controller = new AbortController()
      await stream(legacy.value ? path : path + '/stream', payload, controller.signal, (event, data) => {
        if (event === 'message') lines.value.at(-1)!.content += data.Content ?? data.content ?? ''
        if (event === 'tool_call') progress.value = '正在调用 ' + data.ToolName
        if (event === 'plan_task_start') progress.value = data.TaskGoal || '执行子任务…'
        if (event === 'done') accept(data)
      })
    } else {
      const result = await request<StreamData>(path, 'POST', payload)
      if (task) accept(result)
      else lines.value.at(-1)!.content = result.content || ''
    }
    input.value = attachment.value = ''
  } catch (cause) {
    if (!lines.value.at(-1)?.content) lines.value.splice(-2)
    throw cause
  } finally {
    await history().catch(cause => { error.value = message(cause) })
  }
}
onMounted(() => guard(async () => {
  await history()
  models.value = await request<Choice[]>('/ai-properties/enabled') || []
  if (props.agent) {
    for (let n = 1; ; n++) {
      const result = await request<{ data: (Choice & {is_enabled:boolean})[]; total:number }>('/agent-properties?page=' + n + '&size=100')
      agents.value.push(...(result.data || []).filter(item => item.is_enabled))
      if (!result.data?.length || n * 100 >= result.total) break
    }
  }
}))
</script>

<template>
  <div class="page-heading">
    <h1>{{ agent ? 'Agent 工作台' : 'AI 聊天' }}</h1>
    <p class="lead">{{ agent ? '提交任务，查看工具调用和运行记录。' : '选择模型，开始或继续一段对话。' }}</p>
  </div>
  <div class="chat-grid">
    <aside class="panel">
      <button class="primary full" :disabled="busy" @click="reset">新建会话</button>
      <p v-if="!rows.length && !busy" class="muted">暂无历史会话</p>
      <button v-for="row in rows" :key="row.session_id" class="session-item" :disabled="busy"
        :aria-pressed="selected?.session_id === row.session_id" @click="guard(() => open(row))">
        {{ row.title }} <small>{{ row.status === 0 ? '已结束 · ' : '' }}{{ row.updated_time }}</small>
      </button>
      <div v-if="total > 10" class="actions">
        <button class="text-button" :disabled="busy || page === 1" @click="guard(() => history(page - 1))">上一页</button>
        <button class="text-button" :disabled="busy || page * 10 >= total" @click="guard(() => history(page + 1))">下一页</button>
      </div>
    </aside>
    <section class="panel">
      <div class="field-heading">
        <h2>{{ selected?.title || (agent ? '新任务' : '新对话') }}</h2>
        <div v-if="selected">
          <button v-if="!agent" class="text-button" :disabled="busy" @click="guard(() => manage('rename'))">重命名</button>
          <button v-if="selected.status" class="text-button" :disabled="busy" @click="guard(() => manage('end'))">结束会话</button>
          <button v-if="!agent" class="text-button" :disabled="busy" @click="guard(() => manage('delete'))">删除</button>
        </div>
      </div>
      <div v-if="selected?.status !== 0" class="controls">
        <label v-if="agent">执行方式
          <select v-model="config" :disabled="busy || !!selected">
            <option :value="0">自主 Agent</option>
            <option v-if="config && !agents.some(a => a.id === config)" :value="config">原 Agent 配置不可用</option>
            <option v-for="item in agents" :key="item.id" :value="item.id">普通会话 · {{ item.name }}</option>
          </select>
        </label>
        <label v-if="!legacy">模型
          <select v-model="model" :disabled="busy || (!agent && !!selected)">
            <option :value="0">服务端默认模型</option>
            <option v-if="model && !models.some(m => m.id === model)" :value="model">原模型不可用</option>
            <option v-for="item in models" :key="item.id" :value="item.id">{{ item.name }}</option>
          </select>
        </label>
        <label v-if="!legacy"><input v-model="streaming" type="checkbox" :disabled="busy"> 流式输出</label>
      </div>
      <div ref="feed" class="messages" aria-live="polite">
        <article v-for="(line, i) in lines" :key="i" :class="{ mine: line.role === 'user' }">
          <small>{{ line.role === 'user' ? '我' : '助手' }}</small>
          <div class="preserve">{{ line.content }}</div>
        </article>
      </div>
      <p v-if="error" role="alert" class="error">{{ error }}</p>
      <p v-if="progress" role="status">{{ progress }}</p>
      <form v-if="selected?.status !== 0" @submit.prevent="guard(send)">
        <label for="prompt">{{ agent ? '任务内容' : '消息' }}</label>
        <textarea id="prompt" v-model="input" :disabled="busy" rows="4" :placeholder="agent ? '例如，分析下面的项目经历并设计练习计划' : '输入问题，按 Ctrl / ⌘ + Enter 发送'" @keydown.ctrl.enter.prevent="guard(send)" @keydown.meta.enter.prevent="guard(send)"></textarea>
        <div class="actions">
          <button class="primary" :disabled="busy || !input.trim()">{{ agent ? '执行任务' : '发送' }}</button>
          <button v-if="busy && progress && (streaming || legacy)" class="secondary" type="button" @click="controller?.abort()">停止接收</button>
          <label v-if="agent" class="secondary">上传文件<input class="file-input" type="file" :disabled="busy" @change="guard(() => upload($event))"></label>
        </div>
        <small v-if="agent">{{ attachment || 'PDF 和文本的提取内容会加入输入框，请检查后再发送。' }}</small>
      </form>
      <p v-else class="muted">会话已结束，可从左侧新建会话。</p>
    </section>
  </div>
  <RunPanel v-if="agent" :run="run" />
</template>
