<script setup lang="ts">
import { ref, provide } from 'vue'
import { account } from './api'
type Note = { topic:string; title:string; body:string }
const notes = ref<Note[]>([])
const storageKey = 'ai-meeting.notes.'+account.value!.username
const noteError = ref('')
try { notes.value = JSON.parse(localStorage.getItem(storageKey) || '[]') }
catch { noteError.value = '无法读取浏览器笔记。' }
const dialog = ref<HTMLDialogElement>()
const editing = ref(-1)
const draft = ref<Note>({topic:'模拟面试',title:'',body:''})
function show(index = -1, topic = '模拟面试') {
  editing.value = index
  draft.value = {...(notes.value[index] || {topic, title:'', body:''})}
  dialog.value?.showModal()
}
function save(remove=false) {
  const next = notes.value.slice()
  if (remove) {
    if (!confirm('确定删除这条笔记？')) return
    next.splice(editing.value,1)
  } else if (editing.value<0) next.unshift(draft.value)
  else next[editing.value]=draft.value
  try {
    localStorage.setItem(storageKey, JSON.stringify(next))
    notes.value = next
    noteError.value=''
    dialog.value?.close()
  } catch { noteError.value='未能保存，请检查浏览器存储空间与权限。' }
}
provide('notebook', { notes, show })
defineExpose({ show })
</script>
<template>
  <slot/>
  <dialog ref="dialog" aria-labelledby="note-title">
    <button class="close" aria-label="关闭" @click="dialog?.close()">×</button>
    <small>你的面试笔记</small>
    <h2 id="note-title">{{editing===-2?'所有笔记':editing===-1?'记下一个想法':'编辑笔记'}}</h2>
    <template v-if="editing===-2">
      <button v-for="(note,i) in notes" :key="i" class="session-item" @click="show(i)">{{note.title}}<small>{{note.topic}}</small></button>
    </template>
    <form v-else @submit.prevent="save()">
      <label>笔记来源<select v-model="draft.topic"><option>模拟面试</option><option>智能体任务</option><option>自由对话</option><option>面试复盘</option></select></label>
      <label>标题<input v-model.trim="draft.title" required maxlength="80" placeholder="下一次练习的重点"></label>
      <label>笔记内容<textarea v-model.trim="draft.body" rows="5" required placeholder="写下你的想法…"></textarea></label>
      <small>仅保存在当前浏览器中。</small>
      <div class="actions">
        <button v-if="editing>=0" class="text-button" type="button" @click="save(true)">删除</button>
        <button type="button" class="secondary" @click="dialog?.close()">取消</button><button class="primary">保存笔记　＋</button>
      </div>
    </form>
    <p v-if="noteError" class="error">{{ noteError }}</p>
  </dialog>
</template>
