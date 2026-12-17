<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { account, api, ApiError, message, type Answer, type Feedback, type Question } from './api'

const props = defineProps<{ id: string }>()
const router = useRouter()
const storageKey = 'ai-meeting.pending.' + account.value?.username + '.' + props.id
function readPending(): Answer | undefined {
  try {
    const item = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null')
    if (typeof item?.request_id === 'string' && typeof item.question_number === 'string' &&
        typeof item.answer_content === 'string') return item
  } catch { /* Ignore an invalid draft. */ }
}
const pending = ref(readPending())
const question = ref<Question>()
const feedback = ref<Feedback>()
const draft = ref(pending.value?.answer_content || '')
const loading = ref(true)
const busy = ref(false)
const finalizing = ref(false)
const closing = ref(false)
const error = ref('')
const unprepared = ref(false)
const retryingPrevious = computed(() => !!pending.value && pending.value.question_number !== question.value?.question_number)

async function load() {
  loading.value = true
  error.value = ''
  unprepared.value = false
  try {
    const active = await api.question(props.id)
    if (!active.finished && !active.question) throw new Error('题面暂时不可用，请重新加载。')
    question.value = active
  } catch (cause) {
    question.value = undefined
    unprepared.value = cause instanceof ApiError && cause.code === -2001
    error.value = message(cause)
  } finally {
    loading.value = false
  }
}

async function submit() {
  const current = question.value
  if (busy.value || closing.value || !current) return
  const answer = draft.value.trim()
  const old = pending.value
  if (!old && (!answer || current.finished)) return
  if (old && !retryingPrevious.value && !answer) return
  const submission = old && (retryingPrevious.value || old.answer_content === answer)
    ? old
    : { request_id: crypto.randomUUID(), question_number: current.question_number, answer_content: answer }
  pending.value = submission
  sessionStorage.setItem(storageKey, JSON.stringify(submission))
  busy.value = true
  error.value = ''
  try {
    const result = await api.answer(props.id, submission)
    feedback.value = result
    pending.value = undefined
    sessionStorage.removeItem(storageKey)
    draft.value = ''
    if (result.finished) question.value = { ...current, finished: true }
    else {
      question.value = undefined
      await load()
    }
  } catch (cause) {
    const failure = message(cause)
    await load()
    error.value = failure
  } finally {
    busy.value = false
  }
}

function discardPending() {
  pending.value = undefined
  draft.value = ''
  sessionStorage.removeItem(storageKey)
}

async function finish() {
  if (busy.value || finalizing.value) return
  closing.value = true
  finalizing.value = true
  error.value = ''
  try {
    await api.finish(props.id)
    await api.endConversation(props.id)
    discardPending()
    await router.replace('/review/' + encodeURIComponent(props.id))
  } catch (cause) {
    error.value = '结束操作未全部完成。' + message(cause)
  } finally {
    finalizing.value = false
  }
}
onMounted(load)
</script>

<template>
  <div class="page-heading">
    <RouterLink class="back" to="/history">← 历史练习</RouterLink>
    <h1>面试练习</h1>
    <p class="lead">围绕题目写出你的做法、依据和结果。</p>
  </div>
  <p v-if="loading" class="muted" role="status">正在读取会话进度…</p>
  <p v-if="error" class="error" role="alert">{{ error }}</p>
  <div v-if="!loading && !question" class="actions">
    <RouterLink v-if="unprepared" class="secondary" :to="'/prepare/' + encodeURIComponent(id)">返回准备材料</RouterLink>
    <button v-else class="secondary" @click="load">重新加载</button>
  </div>
  <div v-if="question && !loading" class="page-grid">
    <section class="panel">
      <template v-if="closing">
        <h2>结束练习</h2>
        <button class="primary" :disabled="finalizing" @click="finish">{{ finalizing ? '正在结束…' : '重试结束' }}</button>
      </template>
      <template v-else>
        <div v-if="pending" class="notice">
          <p>上一笔提交尚未确认。可用原请求重试，避免重复计分。</p>
          <div v-if="retryingPrevious" class="actions">
            <button class="secondary" :disabled="busy" @click="submit">重取上一题反馈</button>
            <button class="text-button" :disabled="busy" @click="discardPending">继续当前进度</button>
          </div>
        </div>
        <template v-if="question.finished">
          <h2>本次练习已答完</h2>
          <button class="primary" :disabled="busy" @click="finish">查看复盘</button>
        </template>
        <template v-else>
          <p class="eyebrow">{{ question.is_follow_up ? '追问' : '当前题目' }} · {{ question.question_number }}</p>
          <h2 class="question">{{ question.question }}</h2>
          <form @submit.prevent="submit">
            <label for="answer">你的回答</label>
            <textarea id="answer" v-model="draft" :disabled="busy || !!pending" rows="7" placeholder="描述你当时的思路与具体行动"></textarea>
            <div class="actions">
              <button class="primary" :disabled="busy || retryingPrevious || !draft.trim() || !question.question">{{ busy ? '正在评分…' : pending ? '重试提交' : '提交回答' }}</button>
              <button v-if="pending && !retryingPrevious" type="button" class="text-button" :disabled="busy" @click="discardPending">放弃待确认的提交</button>
              <button v-if="!pending" type="button" class="secondary" :disabled="busy" @click="finish">结束并复盘</button>
            </div>
          </form>
        </template>
      </template>
    </section>
    <aside class="side-panel" aria-live="polite">
      <h2>本轮反馈</h2>
      <template v-if="feedback">
        <span class="score">{{ feedback.score }}</span>
        <p class="muted">第 {{ feedback.question_number }} 题 · 模型评分</p>
        <p v-if="feedback.total_score != null">主问题累计平均分 {{ feedback.total_score }}</p>
        <p class="preserve">{{ feedback.feedback }}</p>
      </template>
      <p v-else class="muted">提交回答后，反馈会显示在这里。</p>
    </aside>
  </div>
</template>
