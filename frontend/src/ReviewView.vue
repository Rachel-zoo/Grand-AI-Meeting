<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api, ApiError, message, request, type Feedback, type Report } from './api'

const props = defineProps<{ id: string }>()
const report = ref<Report>()
const tips = ref<string[]>([])
const busy = ref(true)
const error = ref('')
const tipsError = ref('')
const empty = ref(false)

const turns = ref<Feedback[]>([])
const axes = ref<{dimension:string;value:number}[]>([])
const questions = ref<string[]>([])
const archiveError = ref('')
const messages = ref<{role:string;content:string}[]>([])
const logState = ref('')
async function readMessages() {
  logState.value = '正在读取…'
  try {
    messages.value = await request<typeof messages.value>('/interview/conversations/' + encodeURIComponent(props.id) + '/messages') || []
    logState.value = messages.value.length ? '' : '暂无单独保存的消息。'
  } catch (e) { logState.value = message(e) }
}
const preview = ref('')
async function readPdf() {
  preview.value = '正在读取…'
  try { preview.value = (await api.preview(props.id)).content || '无提取内容。' }
  catch (e) { preview.value = message(e) }
}
function points(scale?: number) {
  return axes.value.map(({value}, i) => {
    const angle = i * Math.PI / 2
    const r = scale ?? Math.min(100, Math.max(0,value))
    return [150 + Math.sin(angle)*r, 133 - Math.cos(angle)*r].join(',')
  }).join(' ')
}
async function readReport() {
  try {
    report.value = await api.report(props.id)
  } catch (cause) {
    if (!(cause instanceof ApiError) || cause.status !== 404) throw cause
    await api.saveReport(props.id)
    report.value = await api.report(props.id)
  }
}

async function load() {
  busy.value = true
  error.value = ''
  tipsError.value = ''
  empty.value = false
  const [summary, suggestions, archive, chart, list] = await Promise.allSettled([
    readReport(), api.suggestions(props.id), api.turns(props.id), api.radar(props.id), api.questions(props.id)
  ])
  archiveError.value = archive.status === 'rejected' ? message(archive.reason) : ''
  if (archive.status === 'fulfilled') turns.value = archive.value || []
  axes.value = chart.status === 'fulfilled' ? chart.value.dimensions || [] : []
  if (list.status === 'fulfilled') questions.value = Object.values(list.value || {})
  if (summary.status === 'rejected') {
    const cause: unknown = summary.reason
    if (cause instanceof ApiError && cause.code === -2009) empty.value = true
    else error.value = message(cause)
  }
  if (suggestions.status === 'fulfilled') tips.value = Object.values(suggestions.value ?? {}).filter(Boolean)
  else tipsError.value = message(suggestions.reason)
  busy.value = false
}
onMounted(load)
</script>

<template>
  <div class="page-heading">
    <RouterLink class="back" to="/history">← 历史练习</RouterLink>
    <h1>练习复盘</h1>
    <p class="lead">对照每轮回答与反馈，确定下一次练习的重点。</p>
  </div>
  <p v-if="busy" class="muted" role="status">正在读取复盘数据…</p>
  <div v-else class="page-grid">
    <section class="panel">
      <div class="field-heading">
        <h2>逐题复盘 · {{ turns.length }} 轮</h2>
        <button class="secondary" @click="load">重新读取</button>
      </div>
      <p class="muted">按提交顺序展示已归档的作答。刚提交的记录可能稍后出现。</p>
      <p v-if="archiveError" class="error">逐题记录读取失败，{{ archiveError }}</p>
      <article v-for="(turn,index) in turns" :key="index" class="entry-row">
        <p class="eyebrow">第 {{ turn.question_number }} 题 · {{ turn.is_follow_up ? '追问' : '主问题' }} · {{ turn.score }} 分</p>
        <h3 class="question">{{ turn.question }}</h3>
        <h3>你的回答</h3><p class="preserve">{{ turn.answer }}</p>
        <h3>模型反馈</h3><p class="preserve">{{ turn.feedback || '暂无本轮反馈。' }}</p>
      </article>
      <template v-if="!turns.length">
      <h2 v-if="report?.question">最后一轮作答</h2>
      <template v-if="report?.question">
        <p class="eyebrow">第 {{ report.question_num }} 题</p>
        <h3 class="question">{{ report.question }}</h3>
        <h3>你的回答</h3>
        <p class="preserve">{{ report.answer }}</p>
        <h3>模型反馈</h3>
        <p class="preserve">{{ report.suggestions || '暂无本轮反馈。' }}</p>
      </template>
      <p v-else-if="empty" class="muted">这次练习还没有可复盘的作答。刚提交的作答正在归档时，可稍后重新读取。</p>
      <p v-else-if="!error" class="muted">暂无作答摘要。</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      </template>
      <details v-if="questions.length"><summary>全部主问题</summary><ol><li v-for="q in questions" :key="q">{{ q }}</li></ol></details>
      <details @toggle="($event.target as HTMLDetailsElement).open && readMessages()">
        <summary>面试消息记录</summary>
        <p v-if="logState">{{ logState }}</p>
        <article v-for="(line,index) in messages" :key="index" class="entry-row">
          <strong>{{ line.role === 'user' ? '我' : line.role === 'assistant' ? '面试官' : line.role }}</strong>
          <p class="preserve">{{ line.content }}</p>
        </article>
      </details>
      <details @toggle="!preview && ($event.target as HTMLDetailsElement).open && readPdf()"><summary>查看 PDF 简历提取内容（仅上传过 PDF 时可用）</summary><p class="preserve">{{ preview }}</p></details>
    </section>
    <aside class="side-panel">
      <template v-if="report">
        <h2>汇总分数</h2>
        <span class="score">{{ report.score }}</span>
        <p class="muted">来自后端保存的主问题评分汇总。</p>
      </template>
      <h2>能力雷达图</h2>
      <template v-if="axes.length === 4 && axes.some(a => a.value > 0)">
        <svg viewBox="0 0 300 266" role="img" aria-label="四维能力雷达图" width="100%">
          <polygon v-for="r in [25,50,75,100]" :key="r" :points="points(r)" stroke="#adc2ce" fill="none"/>
          <path d="M150 33V233 M50 133H250" stroke="#adc2ce"/>
          <polygon :points="points()" fill="#83abc255" stroke="#435a71" stroke-width="2"/>
          <text v-for="(a,i) in axes" :key="i" :x="[150,270,150,30][i]" :y="[20,138,258,138][i]" text-anchor="middle" font-size="13">{{ a.dimension }}</text>
        </svg>
        <div class="field-heading" v-for="a in axes" :key="a.dimension">{{ a.dimension }} <strong>{{ Number(a.value.toFixed(2)) }}</strong></div>
        <p class="muted">专业技能和综合潜力由简历与面试分数分别按 3∶7 和 4∶6 加权计算。</p>
      </template>
      <p v-else class="muted">暂无可展示的雷达数据，历史缓存可能已过期。</p>
      <h2>准备阶段建议</h2>
      <ul v-if="tips.length" class="tips"><li v-for="(tip, index) in tips" :key="index">{{ tip }}</li></ul>
      <p v-else class="muted">{{ tipsError ? '建议暂时无法读取。' : '暂无准备建议。' }}</p>
    </aside>
  </div>
</template>
