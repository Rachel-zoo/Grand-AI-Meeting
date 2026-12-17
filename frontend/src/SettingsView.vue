<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { account, message, request } from './api'
interface Entry { id: number; name: string; is_enabled: boolean; endpoint?: string; model_type?: string; config?: string; description?: string }
interface Preset { provider: string; display_name: string; endpoint: string; model_type: string }
interface Threshold { threshold: number; min_threshold: number; max_threshold: number }
interface User { username: string; phone: string; email: string; is_admin: boolean }
const tabs = ['模型管理', 'Agent 配置', '个人资料', '用户管理']
const tab = ref(0)
const rows = ref<Entry[]>([])
const presets = ref<Preset[]>([])
const threshold = ref<Threshold>()
const user = ref<User>()
const users = ref<User[]>([])
const total = ref(0)
const page = ref(1)
const error = ref('')
const note = ref('')
const busy = ref(false)
const provider = ref('')
function blank() {
  return { id: 0, name: '', model_type: '', endpoint: '', api_key: '', api_secret: '', config: '', description: '' }
}
const form = ref(blank())
function edit(entry?: Entry) {
  form.value = { ...blank(), ...entry }
  provider.value = ''
}
function preset() {
  const selected = presets.value.find(item => item.provider === provider.value)
  form.value.endpoint = selected?.endpoint || ''
  form.value.model_type = selected?.model_type || ''
}
function root() { return tab.value === 0 ? '/ai-properties' : '/agent-properties' }
async function perform(action: () => Promise<void>, success = '') {
  if (busy.value) return
  busy.value = true
  note.value = error.value = ''
  try { await action(); note.value = success }
  catch (cause) { error.value = message(cause) }
  finally { busy.value = false }
}
async function load(target = 1) {
  const query = '?page=' + target + '&size=10'
  if (tab.value < 2) {
    const result = await request<{data: Entry[]; total: number}>(root() + query)
    rows.value = result.data || []
    total.value = result.total
    if (tab.value === 0) presets.value = await request<Preset[]>('/ai-properties/presets')
  } else if (tab.value === 2) {
    threshold.value = await request<Threshold>('/ai/memory/threshold')
  } else {
    const result = await request<{ data: User[]; total: number }>('/users/page' + query)
    users.value = result.data || []
    total.value = result.total
  }
  page.value = target
}
function select(index: number) {
  tab.value = index
  rows.value = []
  total.value = 0
  edit()
  void perform(() => load())
}
async function save() {
  const data = form.value
  if (data.config.trim()) JSON.parse(data.config)
  const url = root() + (!data.id && provider.value ? '/preset' : '')
  await request(url, data.id ? 'PUT' : 'POST', { ...data, provider: provider.value })
  edit()
  await load()
}
function remove(item: Entry) {
  if (!confirm('确定删除「' + item.name + '」？此操作会影响使用该配置的会话。')) return
  void perform(async () => {
    await request(root() + '/' + item.id, 'DELETE')
    edit()
    await load(rows.value.length === 1 && page.value > 1 ? page.value - 1 : page.value)
  }, '已删除')
}
async function toggle(item: Entry) {
  await request(root() + '/' + item.id + '/status?isEnabled=' + (item.is_enabled ? 0 : 1), 'PUT')
  await load(page.value)
}
function promote(name: string) {
  if (!confirm('将 ' + name + ' 设为管理员？')) return
  void perform(async () => {
    await request('/users/admin', 'POST', name)
    await load(page.value)
  }, '已授予管理员权限')
}
onMounted(() => perform(async () => {
  user.value = await request<User>('/users/actual/' + encodeURIComponent(account.value!.username))
  await load()
}))
</script>

<template>
  <div class="page-heading"><h1>设置与管理</h1></div>
  <div class="segment">
    <button v-for="(label, index) in tabs.slice(0, user?.is_admin ? 4 : 3)" :key="label"
      :aria-pressed="tab === index" :disabled="busy" @click="select(index)">{{ label }}</button>
  </div>
  <p v-if="error" class="error" role="alert">{{ error }}</p>
  <p v-if="note" role="status">{{ note }}</p>
  <div v-if="tab < 2" class="page-grid">
    <section class="panel">
      <h2>{{ tab ? 'Agent 配置' : '模型列表' }}</h2>
      <p class="muted">{{ tab ? '普通 Agent 会话可选择这里的配置。' : '配置由服务端共享。启用后可在聊天和自主任务中选择。' }}</p>
      <p v-if="!busy && !rows.length">{{ tab ? '尚未添加配置。' : '暂无自定义模型，当前可使用服务端默认模型。' }}</p>
      <article v-for="item in rows" :key="item.id" class="entry-row">
        <strong>{{ item.name }}</strong> · {{ item.is_enabled ? '已启用' : '已停用' }}
        <p class="muted">{{ tab ? item.description : item.model_type }} {{ item.endpoint }}</p>
        <div class="actions">
          <button class="secondary" :disabled="busy" @click="edit(item)">编辑</button>
          <button v-if="!tab" class="secondary" :disabled="busy" @click="perform(() => toggle(item))">{{ item.is_enabled ? '停用' : '启用' }}</button>
          <button class="text-button" :disabled="busy" @click="remove(item)">删除</button>
        </div>
      </article>
    </section>
    <form class="panel config-form" @submit.prevent="perform(save, '配置已保存')">
      <h2>{{ form.id ? '编辑' : '新增' }}{{ tab ? ' Agent 配置' : '模型' }}</h2>
      <label v-if="!tab && !form.id">提供商
        <select v-model="provider" @change="preset">
          <option value="">手动配置</option>
          <option v-for="p in presets" :key="p.provider" :value="p.provider">{{ p.display_name }}</option>
        </select>
      </label>
      <label>名称<input v-model.trim="form.name" required></label>
      <label v-if="tab">描述<input v-model="form.description"></label>
      <template v-else>
        <label>模型标识<input v-model.trim="form.model_type" required></label>
        <label>API 地址<input v-model.trim="form.endpoint" required type="url"></label>
        <label>API Key<input v-model.trim="form.api_key" type="password" autocomplete="new-password" :required="!!provider" :placeholder="form.id ? '留空保留原密钥' : ''"></label>
        <label>API Secret（可选）<input v-model.trim="form.api_secret" type="password" autocomplete="new-password"></label>
      </template>
      <label>配置 JSON（可选）<textarea v-model="form.config" rows="3" placeholder="{}"></textarea></label>
      <button class="primary" :disabled="busy">保存配置</button>
      <button v-if="form.id" type="button" class="text-button" @click="edit()">取消编辑</button>
    </form>
  </div>
  <div v-else-if="tab === 2 && user" class="page-grid">
    <form class="panel config-form" @submit.prevent="perform(async () => { await request('/users', 'PUT', { email: user?.email, phone: user?.phone }) }, '资料已更新')">
      <h2>{{ user.username }}</h2>
      <label>邮箱<input v-model.trim="user.email" type="email"></label>
      <label>电话<input v-model.trim="user.phone" type="tel"></label>
      <button class="primary" :disabled="busy">保存资料</button>
    </form>
    <form v-if="threshold" class="panel" @submit.prevent="perform(async () => { threshold = await request<Threshold>('/ai/memory/threshold', 'PUT', {threshold: threshold?.threshold}) }, '阈值已保存')">
      <label>聊天记忆压缩阈值<input v-model.number="threshold.threshold" type="number" :min="threshold.min_threshold" :max="threshold.max_threshold" required></label>
      <small>服务端共享，范围 {{ threshold.min_threshold }}–{{ threshold.max_threshold }}</small>
      <button class="primary" :disabled="busy">保存阈值</button>
    </form>
  </div>
  <section v-else-if="tab === 3" class="panel">
    <article v-for="row in users" :key="row.username" class="entry-row">
      {{ row.username }} · {{ row.is_admin ? '管理员' : '用户' }}
      <button v-if="!row.is_admin" class="secondary" :disabled="busy" @click="promote(row.username)">设为管理员</button>
    </article>
  </section>
  <div v-if="total > 10" class="actions">
    <button class="secondary" :disabled="busy || page === 1" @click="perform(() => load(page - 1))">上一页</button>
    <button class="secondary" :disabled="busy || page * 10 >= total" @click="perform(() => load(page + 1))">下一页</button>
  </div>
</template>
