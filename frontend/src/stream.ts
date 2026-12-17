import { account, setAccount } from './api'

export interface StreamData {
  content?: string
  Content?: string
  ToolName?: string
  TaskGoal?: string
  error?: string
  Err?: string
  run_id?: string
  session_id?: string
  output?: string
  status?: string
}

export async function stream(path: string, body: object, signal: AbortSignal, receive: (event: string, data: StreamData) => void) {
  const user = account.value
  const response = await fetch('/api/xunzhi/v1' + path, {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + user?.token },
    body: JSON.stringify(body),
  })
  if (!response.ok || !response.body) {
    if (response.status === 401 && account.value === user) setAccount(null)
    throw new Error((await response.json().catch(() => null))?.error || '连接失败')
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  let completed = false
  try {
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      buffer += chunk.value
      const frames = buffer.split(/\r?\n\r?\n/)
      buffer = frames.pop() ?? ''
      for (const frame of frames) {
        const lines = frame.split(/\r?\n/)
        const event = lines.find(line => line.startsWith('event:'))?.slice(6).trim() || 'message'
        const raw = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5).replace(/^ /, '')).join('\n')
        let data: StreamData = { content: raw }
        if (!path.startsWith('/agents/') && raw.startsWith('{')) data = JSON.parse(raw)
        if (event === 'error') throw new Error(data.error || data.Err || raw)
        if (event === 'done' || event === 'end') completed = true
        receive(event, data)
      }
    }
    if (!completed) throw new Error('连接提前结束，请从会话记录核对结果。')
  } finally {
    await reader.cancel().catch(() => {})
  }
}
