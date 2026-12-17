import { shallowRef } from 'vue'

export interface Account { token: string; username: string }
const accountKey = 'ai-meeting.account'
function loadAccount(): Account | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(accountKey) ?? 'null')
    return typeof value?.token === 'string' && typeof value?.username === 'string' ? value : null
  } catch {
    return null
  }
}
export const account = shallowRef(loadAccount())
export function setAccount(value: Account | null) {
  account.value = value
  if (value) sessionStorage.setItem(accountKey, JSON.stringify(value))
  else sessionStorage.removeItem(accountKey)
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: number) {
    super(message)
  }
}

export async function request<T>(path: string, method = 'GET', data?: object | string): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' })
  const activeAccount = account.value
  if (activeAccount) headers.set('Authorization', 'Bearer ' + activeAccount.token)
  const form = data instanceof FormData
  if (data && !form) headers.set('Content-Type', 'application/json')
  let response: Response
  try {
    response = await fetch('/api/xunzhi/v1' + path, {
      method, headers, body: form ? data : data ? JSON.stringify(data) : undefined,
      signal: AbortSignal.timeout(140_000),
    })
  } catch {
    throw new ApiError('连接中断或等待超时，请检查服务状态后重试。', 0)
  }
  const payload = await response.json().catch(() => undefined)
  if (!response.ok) {
    if (response.status === 401 && activeAccount && account.value === activeAccount) setAccount(null)
    throw new ApiError(payload?.error || '请求失败，请检查服务是否已启动。', response.status, payload?.code)
  }
  if (payload === undefined) throw new ApiError('服务返回了无法读取的响应。', 502)
  return payload as T
}

export interface Question { question_number: string; question: string; is_follow_up?: boolean; finished?: boolean }
export interface Feedback extends Question {
  answer: string
  score: number
  total_score: number
  feedback: string
  next_question: string
  next_question_number: string
}
export interface Answer { question_number: string; answer_content: string; request_id: string }
export interface Session {
  session_id: string
  title: string
  status: number
  message_cnt: number
  updated_time: string
}
export interface Report {
  question_num: string
  question: string
  answer: string
  score: number
  suggestions: string
}
export type Lines = Record<string, string> | null

const session = (id: string) => '/interview/sessions/' + encodeURIComponent(id)
const conversation = (id: string) => '/interview/conversations/' + encodeURIComponent(id)
export const api = {
  register: (username: string, password: string) => request('/users/register', 'POST', { username, password }),
  login: (username: string, password: string) => request<Account>('/users/login', 'POST', { username, password }),
  create: () => request<{ session_id: string }>('/interview/sessions', 'POST'),
  extract: (id: string, resume_content: string) => request<Question>(session(id) + '/interview-questions', 'POST', { resume_content }),
  upload: (id: string, file: File) => {
    const form = new FormData()
    form.set('file', file)
    return request<Question>(session(id) + '/resume/upload', 'POST', form)
  },
  question: (id: string) => request<Question>(session(id) + '/current-question'),
  answer: (id: string, data: Answer) => request<Feedback>(session(id) + '/interview/answer-json', 'POST', data),
  finish: (id: string) => request(session(id) + '/finish', 'PUT'),
  endConversation: (id: string) => request(conversation(id) + '/end', 'PUT'),
  history: (page: number, size: number) => request<{ data: Session[] | null; total: number }>(
    '/interview/conversations?page=' + page + '&size=' + size,
  ),
  report: (id: string) => request<Report>('/interview/interview/record/' + encodeURIComponent(id)),
  saveReport: (id: string) => request('/interview/interview/record/save-from-redis/' + encodeURIComponent(id), 'POST'),
  score: (id: string) => request<number>(session(id) + '/interview/score'),
  questions: (id: string) => request<Lines>(session(id) + '/interview/questions'),
  turns: (id: string) => request<Feedback[]>(session(id) + '/turns'),
  radar: (id: string) => request<{dimensions: {dimension:string;value:number}[]}>(session(id) + '/radar-chart'),
  preview: (id: string) => request<{content:string}>(session(id) + '/resume/preview'),
  suggestions: (id: string) => request<Lines>(session(id) + '/interview/suggestions'),
}

export function message(error: unknown): string {
  return error instanceof Error ? error.message : '操作失败，请重试。'
}
