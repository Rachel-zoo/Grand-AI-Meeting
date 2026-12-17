import { expect, test, type Page } from '@playwright/test'

const questionOne = '你如何验证分页加载的效果？'
const questionTwo = '刷新后如何还原筛选条件？'
const responseText = '请补充修改前后的量化对比。'

async function stubApi(page: Page, options: { loseFirstAnswer?: boolean; failFirstFinish?: boolean } = {}) {
  let questionNumber = 1
  let ended = false
  let created = false
  let saved = false
  let lastAnswer = ''
  let lost = false
  let failedFinish = false
  const submissions: string[] = []
  const requestResults = new Map<string, object>()
  await page.route('**/api/xunzhi/v1/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/api/xunzhi/v1', '')
    const send = (json: unknown, status = 200) => route.fulfill({ status, json })
    if (path === '/users/register') return send({ message: 'Register success' })
    if (path === '/users/login') return send({ username: 'student', token: 'test-token' })
    if (request.headers().authorization !== 'Bearer test-token') return send({ error: '请登录' }, 401)
    if (path === '/interview/sessions') {
      created = true
      return send({ session_id: 'exercise-1' })
    }
    if (path.startsWith('/interview/sessions/') && (!created || !path.startsWith('/interview/sessions/exercise-1/'))) {
      return send({ error: '面试会话不存在' }, 404)
    }
    if (path.endsWith('/interview-questions') || path.endsWith('/resume/upload')) {
      return send({ session_id: 'exercise-1', question: questionOne, question_number: '1' })
    }
    if (path.endsWith('/current-question')) {
      return send({ question_number: String(questionNumber), question: questionNumber === 1 ? questionOne : questionTwo,
        finished: questionNumber > 2, is_follow_up: false })
    }
    if (path.endsWith('/answer-json')) {
      const body = request.postDataJSON()
      submissions.push(body.request_id)
      const existing = requestResults.get(body.request_id)
      if (existing) return send(existing)
      if (body.question_number !== String(questionNumber)) return send({ error: '题目已更新' }, 409)
      lastAnswer = body.answer_content
      const result = {
        question_number: String(questionNumber), question: questionNumber === 1 ? questionOne : questionTwo,
        answer: lastAnswer, score: 78, total_score: 78, feedback: responseText,
        next_question: questionNumber === 1 ? questionTwo : '', next_question_number: questionNumber === 1 ? '2' : '',
        finished: questionNumber === 2,
      }
      questionNumber++
      requestResults.set(body.request_id, result)
      if (options.loseFirstAnswer && !lost) {
        lost = true
        return route.abort()
      }
      return send(result)
    }
    if (path.endsWith('/finish')) {
      if (options.failFirstFinish && !failedFinish) {
        failedFinish = true
        return send({ error: '暂时无法结束，请重试' }, 500)
      }
      return send({ message: 'Session finished' })
    }
    if (path.endsWith('/end')) {
      ended = true
      return send({ message: 'Conversation ended' })
    }
    if (path.endsWith('/turns')) return send([])
    if (path.endsWith('/radar-chart')) return send({ dimensions: [] })
    if (path.endsWith('/interview/questions')) return send({})
    if (path.endsWith('/suggestions')) return send({ '1': '用具体指标解释优化结果。' })
    if (path.includes('/save-from-redis/')) {
      if (!lastAnswer) return send({ code: -2009, error: '无轮次记录' }, 404)
      saved = true
      return send({ message: 'Save success' })
    }
    if (path.includes('/interview/record/')) {
      if (!saved) return send({ error: 'Not found' }, 404)
      return send({ question: questionNumber === 2 ? questionOne : questionTwo,
        question_num: String(questionNumber - 1), answer: lastAnswer, score: 78, suggestions: responseText })
    }
    if (path === '/interview/conversations') {
      return send({ total: created ? 1 : 0, data: created ? [{
        session_id: 'exercise-1', title: '模拟面试', status: ended ? 0 : 1, updated_time: '2026-12-13 10:00:00',
      }] : null })
    }
    throw new Error('Unexpected request: ' + request.method() + ' ' + path)
  })
  return submissions
}

async function login(page: Page, register = false) {
  await page.goto('/')
  if (register) await page.getByRole('button', { name: '创建账号' }).click()
  await page.getByLabel('用户名').fill('student')
  await page.getByLabel('密码').fill('test-password')
  await page.getByRole('button', { name: register ? '注册并登录' : '登录', exact: true }).click()
  await page.getByRole('link', {name:'开始练习',exact:true}).click()
  await expect(page.getByRole('heading', { name: '准备你的面试' })).toBeVisible()
}

async function startText(page: Page) {
  await page.getByRole('button', { name: '使用示例简历' }).click()
  await page.getByRole('button', { name: '生成题目并开始' }).click()
  await expect(page.getByRole('heading', { name: questionOne })).toBeVisible()
}

test('注册、练习、刷新续答以及从历史回看复盘', async ({ page }) => {
  await stubApi(page)
  await login(page, true)
  await startText(page)
  await page.getByLabel('你的回答').fill('我对比了分页前后的首次加载耗时。')
  await page.getByRole('button', { name: '提交回答' }).click()
  await expect(page.getByText(responseText)).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: questionTwo })).toBeVisible()
  await page.getByLabel('你的回答').fill('将筛选条件保存在页面地址中。')
  await page.getByRole('button', { name: '提交回答' }).click()
  await expect(page.getByRole('heading', { name: '本次练习已答完' })).toBeVisible()
  await page.getByRole('button', { name: '查看复盘' }).click()
  await expect(page.getByText('将筛选条件保存在页面地址中。')).toBeVisible()
  await page.getByRole('link', { name: '历史练习', exact: true }).click()
  await page.getByRole('link', { name: '查看复盘' }).click()
  await expect(page.getByText(responseText)).toBeVisible()
})

test('评分响应丢失后复用原请求 ID，并在刷新后取回反馈', async ({ page }) => {
  const submissions = await stubApi(page, { loseFirstAnswer: true })
  await login(page)
  await startText(page)
  await page.getByLabel('你的回答').fill('记录请求次数。')
  await page.getByRole('button', { name: '提交回答' }).click()
  await expect(page.getByRole('alert')).toContainText('连接中断')
  await page.reload()
  await page.getByRole('button', { name: '重取上一题反馈' }).click()
  await expect(page.getByText(responseText)).toBeVisible()
  expect(submissions).toHaveLength(2)
  expect(submissions[0]).toBe(submissions[1])
  await expect(page.getByRole('heading', { name: questionTwo })).toBeVisible()
  await expect(page.getByLabel('你的回答')).toHaveValue('')
})

test('PDF 校验、结束失败重试和无作答复盘', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await stubApi(page, { failFirstFinish: true })
  await login(page)
  await page.getByRole('button', { name: '上传 PDF' }).click()
  await page.getByRole('button', { name: '生成题目并开始' }).click()
  await expect(page.getByRole('alert')).toContainText('请选择')
  await page.getByLabel('PDF 简历').setInputFiles({
    name: 'sample.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4'),
  })
  await page.getByRole('button', { name: '生成题目并开始' }).click()
  await expect(page.getByRole('heading', { name: questionOne })).toBeVisible()
  await page.getByRole('button', { name: '结束并复盘' }).click()
  await expect(page.getByRole('alert')).toContainText('暂时无法结束')
  await page.getByRole('button', { name: '重试结束' }).click()
  await expect(page.getByText('这次练习还没有可复盘的作答。')).toBeVisible()
  expect(await page.locator('html').evaluate(root => root.scrollWidth <= root.clientWidth)).toBe(true)
})

test('练习桌、浏览器笔记与手机布局', async ({ page }) => {
  await stubApi(page)
  await page.route('**/interview/conversations?*', route => {
    const data = [4, 5, 7, 5, 8, 6, 2].flatMap((count,i) => Array.from({length:count}, (_,j) => {
      const date = new Date()
      date.setDate(date.getDate()-i)
      return {
        session_id: 'sample-'+i+'-'+j, title: j%2 ? '项目经历复盘' : '前端开发模拟面试',
        status: i===0 && j===0 ? 1 : 0, updated_time: date.toLocaleDateString('sv-SE')+' 10:00:00'
      }
    }))
    return route.fulfill({json:{data,total:data.length}})
  })
  await page.setViewportSize({width:1440,height:1000})
  await page.goto('/')
  await page.getByLabel('用户名').fill('student')
  await page.getByLabel('密码').fill('test-password')
  await page.getByRole('button',{name:'登录',exact:true}).click()
  await expect(page.getByRole('heading',{name:'练习节奏'})).toBeVisible()
  await expect(page.locator('.highlight strong')).toHaveText('37')
  await page.locator('.bars button').nth(4).click()
  await page.screenshot({animations:'disabled',path:'test-results/desk.png'})
  await page.getByRole('button',{name:'新建笔记'}).click()
  await page.getByLabel('标题').fill('复习项目')
  await page.getByLabel('笔记内容').fill('准备案例')
  await page.screenshot({animations:'disabled',path:'test-results/modal.png'})
  await page.getByRole('button',{name:/保存笔记/}).click()
  await page.reload()
  await expect(page.getByText('复习项目')).toBeVisible()
  await page.setViewportSize({width:375,height:812})
  await page.screenshot({animations:'disabled',path:'test-results/mobile.png',fullPage:true})
  await expect(page.locator('html').evaluate(el=>el.scrollWidth<=el.clientWidth)).resolves.toBe(true)
  await page.getByRole('button',{name:/查看所有笔记/}).click()
  await page.getByRole('button',{name:/复习项目/}).click()
  await expect(page.getByLabel('笔记内容')).toHaveValue('准备案例')
})

test('答题时记笔记后保留草稿', async ({page}) => {
  await stubApi(page)
  await login(page)
  await startText(page)
  await page.getByLabel('你的回答').fill('尚未提交的内容')
  await page.getByRole('button',{name:'新建笔记'}).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByLabel('你的回答')).toHaveValue('尚未提交的内容')
})

test('桌面页面切换保持外框位置，长历史可滚动，减少动态效果时背景静止', async ({page}) => {
  await stubApi(page)
  await page.emulateMedia({ reducedMotion:'reduce' })
  await page.setViewportSize({width:1366,height:768})
  await login(page)
  const frame = page.locator('#app')
  const main = page.getByRole('main')
  const box = await frame.boundingBox()
  await expect(page.locator('body').evaluate(el => getComputedStyle(el,'::before').animationName)).resolves.toBe('none')
  await page.getByRole('link',{name:'历史练习',exact:true}).click()
  await expect(page.getByText('还没有练习记录。')).toBeVisible()
  expect(await frame.boundingBox()).toEqual(box)
  await page.route('**/interview/interview/records?*',route=>route.fulfill({json:{
    total:10,data:Array.from({length:10},(_,i)=>({session_id:String(i),question:'练习题 '+i,score:80}))
  }}))
  await page.getByRole('button',{name:'已保存报告'}).click()
  await page.getByText('练习题 9').scrollIntoViewIfNeeded()
  await expect(page.getByText('练习题 9')).toBeInViewport()
  expect(await main.evaluate(el=>el.scrollTop)).toBeGreaterThan(0)
  expect(await frame.boundingBox()).toEqual(box)
  await page.getByRole('link',{name:'练习桌',exact:true}).click()
  await expect(page.getByRole('heading',{name:'练习节奏'})).toBeVisible()
  expect(await main.evaluate(el=>el.scrollTop)).toBe(0)
  expect(await frame.boundingBox()).toEqual(box)
})
