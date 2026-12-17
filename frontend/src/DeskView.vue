<script setup lang="ts">
import { computed, onMounted, ref, inject, type Ref } from 'vue'
import { api, message, type Session } from './api'
import Icon from './Icon.vue'
import Waves from './Waves.vue'

const tools = [
  {icon:'book', title:'模拟面试', sub:'简历与项目经历', tag:'练习', text:'粘贴简历或上传 PDF，围绕你的项目经历逐题练习。结束后可以查看评分、追问和改进建议。', path:'/prepare', action:'新建练习'},
  {icon:'agent', title:'智能体任务', sub:'Agent 工作台', tag:'分析', text:'提交任务，上传参考材料，查看每一步的执行记录和工具调用。', path:'/agent', action:'提交任务'},
  {icon:'chat', title:'自由对话', sub:'AI 聊天', tag:'对话', text:'选择模型，讨论面试难点，或继续之前的对话。', path:'/chat', action:'开始对话'}
] as const
const active = ref(0)
const history = ref<Session[]>([])
const error = ref('')
const busy = ref(true)
async function load() {
  busy.value = true
  error.value = ''
  try {
    const all: Session[] = []
    for (let page=1;;page++) {
      const result = await api.history(page, 50)
      all.push(...(result.data || []))
      if (!result.data?.length || all.length >= result.total) break
    }
    history.value = all
  } catch (e) { error.value = message(e) }
  finally { busy.value = false }
}
onMounted(load)
const past = ref(0)
const chosen = ref(6)
const now = new Date()
const days = computed(() => Array.from({length:7}, (_,i) => {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate()-6+i-past.value)
  const key = [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
  return {key, day:'日一二三四五六'[date.getDay()], count:history.value.filter(item => item.updated_time.startsWith(key)).length}
}))
const max = computed(() => Math.max(1,...days.value.map(d=>d.count)))
const sum = computed(() => days.value.reduce((n,d)=>n+d.count,0))
const completed = computed(() => history.value.filter(s => !s.status).length)
const stats = computed(() => [['全部练习',history.value.length],['进行中',history.value.length-completed.value],['已结束',completed.value]])
const {notes,show} = inject<{notes:Ref<{title:string}[]>; show:(index?:number,topic?:string)=>void}>('notebook')!
</script>
<template>
  <div class="desk">
    <section class="rhythm panel">
      <div class="field-heading">
        <h1><i><Icon name="book"/></i>练习节奏</h1>
        <select v-model="past" aria-label="统计周期"><option :value="0">近七天</option><option :value="7">前七天</option></select>
      </div>
      <p>从一道题开始，<br>留一点时间回顾自己的回答。</p>
      <p v-if="error" class="error">{{ error }} <button class="text-button" @click="load">重试</button></p>
      <div class="caption">按最后更新日期统计 · 场</div>
      <div class="plot">
        <div class="highlight">
          <span>七天内更新</span>
          <strong>{{ busy || error ? '—' : sum }}</strong>
          <span>{{days[0]?.key.slice(5)}} 至 {{ days[6]?.key.slice(5) }}</span>
          <RouterLink to="/prepare">开始新练习　→</RouterLink>
        </div>
        <div class="bars">
          <button v-for="(d,i) in days" :key="d.key" :aria-label="d.key+' 更新 '+d.count+' 场'" :aria-pressed="chosen===i" @click="chosen=i" @mouseenter="chosen=i" @focus="chosen=i">
            <span class="stem" :style="{height:(24+42*d.count/max)+'%'}"><b v-if="chosen===i">{{ busy || error ? '—' : d.count+' 场' }}</b></span>
            <span class="weekday">{{d.day}}</span>
          </button>
        </div>
      </div>
    </section>
    <section class="shelf">
      <div class="field-heading"><h2>我的练习工具</h2><RouterLink to="/history">查看历史 →</RouterLink></div>
      <article v-for="(tool,i) in tools" :key="tool.path">
        <button class="tool" :aria-expanded="active===i" @click="active=active===i?-1:i">
          <i><Icon :name="tool.icon"/></i><span><strong>{{tool.title}}</strong><em>{{tool.tag}}</em><small>{{tool.sub}}</small></span>
          <Icon name="down"/>
        </button>
        <div v-if="active===i" class="tool-body">
          <div><em v-for="tag in [['逐题反馈','能力雷达图'],['任务计划','步骤回放'],['多轮交流','模型选择']][i]" :key="tag">{{tag}}</em></div>
          <p>{{tool.text}}</p>
          <div class="field-heading"><button @click="show(-1,tool.title)"><Icon name="edit"/> 记笔记</button><RouterLink :to="tool.path">{{tool.action}} ＋</RouterLink></div>
        </div>
      </article>
    </section>
    <div class="lower">
      <section class="recent">
        <div class="field-heading"><h2>最近练习</h2><RouterLink to="/history">查看全部</RouterLink></div>
        <RouterLink v-for="s in history.slice(0,2)" :key="s.session_id" class="recent-row" :to="(s.status?'/practice/':'/review/')+encodeURIComponent(s.session_id)">
          <i><Icon name="book"/></i><span><strong>{{s.title || '模拟面试'}}</strong><small>{{s.updated_time.slice(0,10)}} · {{s.status?'进行中':'已结束'}}</small></span><b>→</b>
        </RouterLink>
        <template v-if="!history.length">
          <RouterLink v-for="(label,i) in ['简历模拟面试','智能体练习计划']" :key="label" :to="i?'/agent':'/prepare'" class="recent-row">
            <i><Icon :name="i?'agent':'book'"/></i><span><strong>{{label}}</strong><small>{{i?'拆解练习目标':'创建第一次练习'}}</small></span><b>＋</b>
          </RouterLink>
        </template>
      </section>
      <section class="thought">
        <Waves/><small>面试笔记 · {{ notes.length }}</small>
        <h2>{{notes[0]?.title || '留一点空间，\n记下新的想法。'}}</h2>
        <button v-if="notes.length" @click="show(-2)">查看所有笔记 →</button>
        <span v-else>保存在此浏览器中</span>
        <button class="write" @click="show()">写一条笔记 <span>→</span></button>
      </section>
    </div>
    <section class="overview panel">
      <div class="field-heading"><h2>练习概览</h2><span><Icon name="date"/> {{now.getFullYear()}} 年 {{now.getMonth()+1}} 月</span></div>
      <div class="metrics"><div v-for="[label,value] in stats" :key="label">{{label}}<strong>{{busy||error?'—':String(value).padStart(2,'0')}}</strong></div></div>
      <div class="field-heading"><span>全部面试会话</span><RouterLink to="/history">打开记录 →</RouterLink></div>
    </section>
  </div>
</template>
