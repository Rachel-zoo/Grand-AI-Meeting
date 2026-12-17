import { expect, test } from '@playwright/test'

function samplePdf(): Buffer {
  const stream = 'BT /F1 12 Tf 30 100 Td (Student developer: Vue and API integration.) Tj ET'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 160] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((object, index) => {
    offsets.push(pdf.length)
    pdf += (index + 1) + ' 0 obj\n' + object + '\nendobj\n'
  })
  const xref = pdf.length
  pdf += 'xref\n0 6\n0000000000 65535 f \n'
  for (const offset of offsets.slice(1)) pdf += String(offset).padStart(10, '0') + ' 00000 n \n'
  return Buffer.from(pdf + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n')
}

test('本地 Go API 联调：注册、出题、答题、历史续答、复盘和 PDF 解析', async ({ page }) => {
  test.skip(process.env.AI_MEETING_INTEGRATION !== '1', '需要单独启动本地后端和模型')
  test.setTimeout(300_000)
  await page.goto('/')
  await page.getByRole('button', { name: '创建账号' }).click()
  await page.getByLabel('用户名').fill('tester' + Date.now())
  await page.getByLabel('密码').fill('integration-test-password')
  await page.getByRole('button', { name: '注册并登录' }).click()
  await page.getByRole('link', {name:'开始练习',exact:true}).click()
  await expect(page.getByRole('heading', { name: '准备你的面试' })).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: '使用示例简历' }).click()
  await page.getByRole('button', { name: '生成题目并开始' }).click()
  await expect(page.getByLabel('你的回答')).toBeVisible({ timeout: 135_000 })
  await page.getByLabel('你的回答').fill('我记录请求耗时和返回大小，再比较分页前后的首屏数据。')
  let originalRequestId = ''
  await page.route('**/interview/answer-json', async route => {
    originalRequestId = route.request().postDataJSON().request_id
    const response = await route.fetch({ timeout: 135_000 })
    expect(response.ok()).toBe(true)
    await route.abort()
  }, { times: 1 })
  await page.getByRole('button', { name: '提交回答' }).click()
  await expect(page.getByRole('button', { name: '重取上一题反馈' })).toBeVisible({ timeout: 135_000 })
  const [retry] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/interview/answer-json')),
    page.getByRole('button', { name: '重取上一题反馈' }).click(),
  ])
  expect(retry.postDataJSON().request_id).toBe(originalRequestId)
  await expect(page.locator('.score')).toBeVisible({ timeout: 135_000 })
  const exerciseUrl = page.url()
  await page.getByRole('link', { name: '历史练习', exact: true }).click()
  await page.getByRole('link', { name: '继续练习' }).click()
  await expect(page).toHaveURL(exerciseUrl)
  await expect(page.getByRole('heading', { name: '面试练习' })).toBeVisible()
  await page.getByLabel('你的回答').fill('第二轮回答' + '详细说明'.repeat(260) + '保留结尾')
  await page.getByRole('button', { name: '提交回答' }).click()
  await expect(page.locator('.score')).toBeVisible()
  const finish = page.getByRole('button', { name: /结束并复盘|查看复盘/ })
  await finish.click()
  await expect(page.getByRole('heading', { name: '练习复盘' })).toBeVisible()
  await expect(page.getByText(/保留结尾/)).toBeVisible()
  await expect(page.getByRole('img', {name:'四维能力雷达图'})).toBeVisible()
  await expect(page.getByText('我记录请求耗时和返回大小，再比较分页前后的首屏数据。')).toBeVisible({ timeout: 15_000 })
  await page.getByRole('link', { name: '历史练习', exact: true }).click()
  await page.getByRole('button', {name:'已保存报告'}).click()
  await page.getByRole('link', { name: '查看复盘' }).click()
  await expect(page.getByRole('heading', { name: '练习复盘' })).toBeVisible()
  const log = page.waitForResponse(r => r.url().endsWith('/messages'))
  await page.getByText('面试消息记录').click()
  expect((await log).ok()).toBeTruthy()
  await page.getByRole('link', { name: '开始练习' }).click()
  await page.getByRole('button', { name: '上传 PDF' }).click()
  await page.getByLabel('PDF 简历').setInputFiles({
    name: 'sample.pdf', mimeType: 'application/pdf', buffer: samplePdf(),
  })
  await page.getByRole('button', { name: '生成题目并开始' }).click()
  await expect(page.getByLabel('你的回答')).toBeVisible({ timeout: 135_000 })
})

test('本地 Go API 联调：聊天、Agent 回放与管理页面', async ({page}) => {
  test.skip(process.env.AI_MEETING_INTEGRATION !== '1')
  await page.goto('/')
  await page.getByRole('button', {name:'创建账号'}).click()
  await page.getByLabel('用户名').fill('chat' + Date.now())
  await page.getByLabel('密码').fill('integration-test-password')
  await page.getByRole('button', {name:'注册并登录'}).click()
  for (const name of ['AI 聊天','Agent 工作台']) {
    await page.getByRole('link', {name}).click()
    await expect(page.getByRole('heading',{name, exact:true})).toBeVisible()
    await page.locator('#prompt').fill('请帮我准备面试')
    await page.locator('.chat-grid form .primary').click()
    await expect(page.locator('.messages')).toContainText('本地联调回复')
    if (name === 'Agent 工作台') await expect(page.getByText('执行详情')).toBeVisible()
    await page.locator('aside .session-item').first().click()
    await expect(page.locator('.messages')).toContainText('本地联调回复')
    await page.getByLabel('流式输出').uncheck()
    await page.locator('#prompt').fill('还有其他建议吗')
    await page.locator('.chat-grid form .primary').click()
    await expect(page.locator('.messages article').last()).toContainText('本地联调回复')
    await expect(page.locator('.messages article')).toHaveCount(4)
  }
  await page.getByRole('link',{name:'设置与管理'}).click()
  await expect(page.getByLabel('提供商').locator('option').nth(1)).toBeAttached()
  await page.getByRole('button',{name:'Agent 配置'}).click()
  await expect(page.getByLabel('描述')).toBeEnabled()
  await page.getByRole('button',{name:'个人资料'}).click()
  await expect(page.getByLabel('聊天记忆压缩阈值')).toBeVisible()
})

test('本地配置生命周期、普通 Agent 续聊', async ({page}) => {
  test.skip(process.env.AI_MEETING_INTEGRATION !== '1')
  const tag = 'config' + Date.now()
  await page.goto('/')
  await page.getByRole('button', {name:'创建账号'}).click()
  await page.getByLabel('用户名').fill(tag)
  await page.getByLabel('密码').fill('integration-test-password')
  await page.getByRole('button', {name:'注册并登录'}).click()
  const button = (name: string) => page.getByRole('button',{name,exact:true})
  page.on('dialog', dialog => dialog.accept())
  for (const agent of [false,true]) {
    await page.getByRole('link',{name:'设置与管理'}).click()
    if (agent) await button('Agent 配置').click()
    await page.getByLabel('名称').fill(tag)
    if (!agent) {
      await page.getByLabel('模型标识').fill('fixture')
      await page.getByLabel('API 地址').fill('http://127.0.0.1:18082/chat/completions')
      await page.getByLabel('API Key').fill('fixture-only')
    } else await page.getByLabel('描述').fill('面试助手')
    await button('保存配置').click()
    const row = page.locator('.entry-row').filter({hasText:tag})
    await expect(row).toBeVisible()
    await row.getByText('编辑').click()
    await page.getByLabel('名称').fill(tag+'new')
    await button('保存配置').click()
    await expect(row).toContainText(tag+'new')
    if (!agent) {
      await row.getByText('停用',{exact:true}).click()
      await expect(row).toContainText('已停用')
      await row.getByText('启用',{exact:true}).click()
      await expect(row).toContainText('已启用')
    } else {
      await page.getByRole('link',{name:'Agent 工作台'}).click()
      await page.getByLabel('执行方式').selectOption({label:'普通会话 · '+tag+'new'})
      await page.locator('#prompt').fill('联调普通会话')
      await button('执行任务').click()
      await expect(page.locator('.messages')).toContainText('本地联调回复')
      await page.reload()
      await page.locator('aside .session-item').first().click()
      await expect(page.getByLabel('执行方式').locator('option:checked')).toContainText(tag+'new')
      await page.getByRole('link',{name:'设置与管理'}).click()
      await button('Agent 配置').click()
    }
    await row.getByText('删除').click()
    await expect(row).toHaveCount(0)
  }
})
