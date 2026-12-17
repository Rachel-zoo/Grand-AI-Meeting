<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { api, message } from './api'

const props = defineProps<{ id?: string }>()
const router = useRouter()
const sessionId = ref(props.id || undefined)
const mode = ref<'text' | 'pdf'>('text')
const resume = ref('')
const file = ref<File>()
const busy = ref(false)
const error = ref('')
const sample = '计算机科学专业应届生。与两位同学合作开发课程预约系统，负责 Vue 页面与 REST API 联调。通过分页和筛选减少列表加载量，使用浏览器测试覆盖预约冲突和刷新后的状态恢复。'

function selectFile(event: Event) {
  file.value = (event.currentTarget as HTMLInputElement).files?.[0]
  error.value = ''
}

async function start() {
  if (busy.value) return
  const selectedFile = file.value
  const text = resume.value.trim()
  if (mode.value === 'text' && !text) {
    error.value = '请输入简历内容。'
    return
  }
  if (mode.value === 'pdf' && (!selectedFile || !/\.pdf$/i.test(selectedFile.name) || selectedFile.size >= 10 * 1024 * 1024)) {
    error.value = '请选择小于 10 MB 的 PDF 文件。'
    return
  }
  busy.value = true
  error.value = ''
  try {
    sessionId.value ??= (await api.create()).session_id
    const result = mode.value === 'pdf' && selectedFile
      ? await api.upload(sessionId.value, selectedFile)
      : await api.extract(sessionId.value, text)
    if (!result.question || !result.question_number) throw new Error('尚未取得首题，请重试。')
    await router.push('/practice/' + encodeURIComponent(sessionId.value))
  } catch (cause) {
    error.value = message(cause)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="page-heading">
    <p class="eyebrow">开始练习</p>
    <h1>准备你的面试</h1>
    <p class="lead">提供一段简历或项目经历，系统会生成练习题。</p>
  </div>
  <div class="page-grid">
    <section class="panel">
      <h2>练习材料</h2>
      <div class="segment" aria-label="简历提供方式">
        <button type="button" :aria-pressed="mode === 'text'" :disabled="busy" @click="mode = 'text'">粘贴文本</button>
        <button type="button" :aria-pressed="mode === 'pdf'" :disabled="busy" @click="mode = 'pdf'">上传 PDF</button>
      </div>
      <form @submit.prevent="start">
        <div v-if="mode === 'text'">
          <div class="field-heading">
            <label for="resume">简历内容</label>
            <button type="button" class="text-button" :disabled="busy" @click="resume = sample">使用示例简历</button>
          </div>
          <textarea id="resume" v-model="resume" :disabled="busy" rows="8" placeholder="写下你的技能、项目职责和成果"></textarea>
        </div>
        <div v-else class="upload">
          <label for="resume-file">PDF 简历</label>
          <input id="resume-file" type="file" accept=".pdf,application/pdf" :disabled="busy" @change="selectFile">
          <small>{{ file?.name || '支持带可选取文本的 PDF，文件小于 10 MB。' }}</small>
        </div>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <p v-if="busy" class="muted" role="status">模型正在根据简历出题，这可能需要一段时间。</p>
        <button class="primary" :disabled="busy">{{ busy ? '正在出题…' : '生成题目并开始' }}</button>
      </form>
    </section>
    <aside class="side-panel">
      <h2>练习流程</h2>
      <ol class="steps"><li>根据简历生成练习题</li><li>逐题回答并查看反馈</li><li>回顾分数与改进建议</li></ol>
      <p class="muted">请先移除姓名、联系方式等个人信息。生成题目时，材料会提交给后端配置的模型服务。</p>
    </aside>
  </div>
</template>
