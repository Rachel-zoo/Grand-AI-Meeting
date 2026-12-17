# AI-Meeting 面试练习室

从文本或 PDF 简历开始模拟面试，逐题查看反馈，可从历史继续练习，结束后可查看逐题复盘和四维雷达图。另有独立的 Agent 工作台、AI 聊天和设置与管理页面。

本地目录 `backend/` 源自小组已有的 Go/Gin 后端提交 `fc494fff04a37d9e4b3a781350f56954bcd793dc`，保留上游 MIT 许可。课程版补充了面试会话归属校验，以及尚未生成报告时的 404 响应。`frontend/` 是独立的 Vue 3、TypeScript 和 Vite 前端。[上游基线](https://github.com/ElvisLin101/ai-meeting/tree/fc494fff04a37d9e4b3a781350f56954bcd793dc)

## 界面预览

以下截图使用本地演示数据，展示桌面端和移动端布局。

### 练习桌

![练习桌与面试统计](界面预览/desk.png)

### 历史练习

![历史练习页面](界面预览/history.png)

### 面试笔记

![面试笔记弹窗](界面预览/modal.png)

### 移动端

<img src="界面预览/mobile.png" alt="移动端练习桌" width="320">

## 本地启动

准备 Docker Desktop、Docker Compose、Node.js 22.12+ 或 24、npm 和 OpenSSL。首次构建需要下载 npm、Go 和容器依赖。

在项目根目录执行：

```sh
sh scripts/setup-local-config.sh
docker compose -p grand-ai-meeting-course up -d --build
npm --prefix frontend ci
npm --prefix frontend run dev -- --host 127.0.0.1
```

打开 [前端](http://127.0.0.1:5173)，注册后选择“使用示例简历”。实际出题和评分需在启动 Compose 前通过当前 shell 或根目录的本地 `.env` 配置 `AI_DEEPSEEK_API_KEY`。调整环境变量后重新运行 Compose 启动命令。前端访问同源 `/api`，Vite 将该路径转到本机 Go 服务。若 8080 被占用，给 Compose 设置 `AI_MEETING_PORT` 并给前端进程设置对应的 `AI_MEETING_BACKEND`。默认仅在本机开放 API，MySQL 和 Redis 通过容器网络访问。

启动后，Go 自带的调试页位于 [8080 端口](http://127.0.0.1:8080/)。可用 `docker compose -p grand-ai-meeting-course logs app` 查看应用启动日志。停止本地服务使用 `docker compose -p grand-ai-meeting-course down`，保留命名卷中的数据。

## 浏览器测试

```sh
npm --prefix frontend run build
cd frontend
npx playwright install chromium
npm test
```

默认运行固定 HTTP 响应的浏览器用例，覆盖注册、首次练习、刷新续答、提交响应丢失、复用请求 ID、PDF 选择、结束重试和复盘。浏览器用例验证页面行为。真实 Go、数据库与模型联调另有独立用例，后端启动后运行：

```sh
AI_MEETING_INTEGRATION=1 npm test -- tests/integration.spec.ts
```

也可在本机用固定模型响应联调真实 Go 服务。另开终端执行 `node scripts/model-fixture.mjs`，在 Docker Desktop 启动 Compose 时为应用设置 `AI_DEEPSEEK_API_KEY=fixture-only` 与 `AI_DEEPSEEK_ENDPOINT=http://host.docker.internal:18081/chat/completions`。启动前端时设置 `VITE_MODEL_FIXTURE=1`，页面会显示验收预览标记。该运行方式会执行真实会话、存储与评分流程，模型输出使用预设内容。切换真实模型时，更新 Compose 的密钥、恢复模型端点并重建应用容器，再关闭前端预览标记。

## 阶段 4 验证记录

| 检查 | 结果 |
| --- | --- |
| Vue 类型检查与生产构建 | 通过 |
| Go 全量回归 | `go test ./...` 通过 |
| Chromium 浏览器测试 | 9 项通过，其中 6 项使用固定 HTTP 响应，3 项接真实 Go、MySQL、Redis 和固定响应模型 |
| 真实 API 测试覆盖 | 注册登录、文本出题、答题响应丢失后按原请求 ID 重取反馈、历史续答、结束、长回答与多轮复盘、PDF 解析、雷达图、聊天、任务回放、配置增删改与模型启停 |
| 外部 DeepSeek 模型 | 待使用有效凭据验证输出质量和延迟 |

## 人工验收路径

1. 新账号登录进入练习桌，选择开始练习，加载示例简历，生成题目。
2. 提交一轮答案，核对本轮反馈，再刷新原页面，确认回到同一会话和当前题。
3. 从历史中继续，选择完成或提前结束，然后查看复盘中保存的题目、回答和反馈。
4. 再次打开历史中的已结束记录，确认可以重读报告。另开一次练习上传有可选取文本的 PDF，观察首题展示。
5. 可在浏览器断网后提交回答，恢复网络并重试，核对答案仍在和题目按服务端的实际状态推进。

6. 打开 AI 聊天，发送消息，再从历史会话继续。可以切换流式输出、重命名、结束和删除会话。
7. 在 Agent 工作台提交自主任务，查看运行记录、步骤和用量。模型返回计划或待确认画像时，可展开计划、确认或拒绝画像。上传 PDF 或文本后先核对输入框中的提取内容，发送时会把文本传给模型。其他格式可能仅保存文件。
8. 在设置与管理中添加普通 Agent 配置，在工作台选择该配置，验证重新载入后能继续会话。普通 Agent 使用默认模型，描述会加入系统提示。自主任务和 AI 聊天可另选已启用的模型。
9. 在个人资料中修改邮箱或电话。管理员可查看用户列表并授权管理员。模型、Agent 配置和记忆压缩阈值由服务端共享，适合可信的本地演示环境。请勿在公共实例中填入个人密钥。

## 练习桌和笔记

练习桌按会话最后更新日期显示近七天或前七天的会话数量。同一会话多次更新仅计入最后一次更新的日期。顶部搜索可按功能名称或关键词跳转，点击顶部的笔记图标可在当前页面写笔记。笔记按账号保存在当前浏览器的 localStorage 中，清除站点数据会删除这些笔记。请勿保存敏感信息。

## 数据和测试边界

- 逐题复盘通过 `GET /api/xunzhi/v1/interview/sessions/:sessionId/turns` 查询当前用户的归档记录。新作答保存全文，旧记录中已截断的内容无法恢复。归档有延迟时可重新读取。
- 雷达图依赖服务端缓存的简历匹配分和面试表现分。专业技能按 30% 和 70% 加权，综合潜力按 40% 和 60% 加权。缓存过期可能导致缺项按零计算或整张图不可用。
- 本地联调模型只返回预设文本，不验证外部模型质量、实际工具调用或画像生成。联调测试会注册测试用户，在本地创建会话及临时配置，请使用单独的测试环境。
