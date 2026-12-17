// Fixed model responses for local integration. Bind locally by default.
import { createServer } from 'node:http'

const questions = {
  questions: ['你如何验证分页加载的效果？', '刷新后如何还原筛选条件？'],
  suggestions: ['用具体指标解释优化结果。'],
  type: '前端',
  resumeScore: 82,
}
const evaluation = {
  score: 86, feedback: '思路清楚，可以补充对比数据与验证条件。',
  follow_up_needed: false, follow_up_question: '', missing_points: [], logic_ok: true,
}
const port = Number(process.env.MODEL_FIXTURE_PORT || '18081')
createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/chat/completions') {
    res.writeHead(404).end()
    return
  }
  try {
    let body = ''
    for await (const chunk of req) body += chunk
    const call = JSON.parse(body)
    const prompt = call.messages?.[0]?.content
    const fixture = prompt?.includes('面试出题官') ? questions : prompt?.includes('面试评分官') ? evaluation : null
    const content = fixture ? JSON.stringify(fixture)
      : '本地联调回复：请用一个具体项目说明你负责的工作、遇到的困难和最后的结果。'
    if (call.stream) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' })
      res.write('data: ' + JSON.stringify({ choices: [{ delta: { content }, finish_reason: 'stop' }] }) + '\n\n')
      res.end('data: [DONE]\n\n')
    } else {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ choices: [{ message: { content }, finish_reason: 'stop' }] }))
    }
  } catch {
    res.writeHead(400).end()
  }
}).listen(port, process.env.MODEL_FIXTURE_HOST || '127.0.0.1', () => {
  console.log('Fixed-response model listening on port', port)
})
