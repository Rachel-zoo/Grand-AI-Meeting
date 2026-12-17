<script setup lang="ts">
import Waves from "./Waves.vue"
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, message, setAccount } from './api'

const router = useRouter()
const route = useRoute()
const registering = ref(false)
const username = ref('')
const password = ref('')
const busy = ref(false)
const error = ref('')

function switchMode() {
  registering.value = !registering.value
  error.value = ''
  password.value = ''
}

async function submit() {
  if (busy.value || !username.value.trim() || !password.value) return
  busy.value = true
  error.value = ''
  try {
    if (registering.value) {
      await api.register(username.value.trim(), password.value)
      registering.value = false
    }
    const result = await api.login(username.value.trim(), password.value)
    if (!result.token) throw new Error('登录响应缺少凭证，请重试。')
    const next = route.query.next
    setAccount(result)
    await router.replace(typeof next === 'string' && /^\/(desk|prepare|practice|history|review|chat|agent|settings)(\/|$)/.test(next) ? next : '/desk')
  } catch (cause) {
    error.value = message(cause)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="entry-layout">
    <section class="entry-intro"><Waves/>
      <p class="eyebrow">模拟面试</p>
      <h1>从你的简历开始练习</h1>
      <p class="lead">按自己的节奏回答面试问题，根据每轮反馈找到下一次练习的重点。</p>
    </section>
    <section class="panel account-panel">
      <h2>{{ registering ? '创建账号' : '登录' }}</h2>
      <form @submit.prevent="submit">
        <label for="username">用户名</label>
        <input id="username" v-model="username" autocomplete="username" required>
        <label for="password">密码</label>
        <input id="password" v-model="password" type="password" :autocomplete="registering ? 'new-password' : 'current-password'" required>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <button class="primary full" :disabled="busy">{{ busy ? '正在处理…' : registering ? '注册并登录' : '登录' }}</button>
      </form>
      <button class="text-button" type="button" :disabled="busy" @click="switchMode">
        {{ registering ? '已有账号，去登录' : '创建账号' }}
      </button>
    </section>
  </div>
</template>
