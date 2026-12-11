# 博客稿件

本批内容来自用户提供的 `博客原稿-20261211-1420.zip`，只读取其中的 Markdown，未读取 Excel 数据表。
`posts/` 保存经过结构检查的正文；标题、摘要、标签和分类映射保存在 `import-20261211.json`。
正文不带重复的一级标题，由博客文章页显示标题。代码片段按原稿保留，不执行其中的命令。

## 去重与缺图

- 原稿共 8 份，去重后为 7 篇。`08-uni-app-AI修图.md` 与 `03-uni-app接AI修图-豆包Seedream4.0.md` 的正文一致，03 多一节上线前检查表，因此保留 03，避免重复发布。
- 归档会话文章中有 5 处 `{{IMG1}}` 至 `{{IMG5}}`，压缩包没有对应图片。正文替换为“截图待补”文字，未伪造图片地址。
- 开机动画文章保留原稿中的 4 张 CSDN 图片链接；正文图片采用 `no-referrer` 策略，没有下载或转存这些图片。
- 原稿无 frontmatter 和发布日期。分类对应现有“技术手记”（`engineering`，ID 1），标签按主题整理。发布时间由 API 首次创建已发布文章时记录。
- 未发现真实 API Key、Token、密码或私钥。示例中的 `ark-xxxxxxxx` 和变量模板按原稿保留。

## 导入

需要 Node.js 20 或更新版本，无需新增依赖。在前端仓库目录运行：

```powershell
node tools/import-markdown.cjs
```

默认仅在本地验证正文、路径、校验值和元数据，输出计划；不登录、不请求 API、不写入文章。
只有显式使用 `--apply` 才会连接服务器。正式导入前应备份数据库。

凭据通过当前进程环境变量提供，脚本不硬编码或输出密码及令牌：

```powershell
$env:DEVLOG_URL = 'http://47.107.239.223/devlog'
$env:DEVLOG_ADMIN_EMAIL = '<管理员邮箱>'
$env:DEVLOG_ADMIN_PASSWORD = '<管理员密码>'
node tools/import-markdown.cjs --apply --report .artifacts/markdown-import-report.json
```

也可以仅提供 `DEVLOG_TOKEN`，或用 `--base` 覆盖 `DEVLOG_URL`：

```powershell
node tools/import-markdown.cjs --apply --base 'http://47.107.239.223/devlog'
```

导入先认证并以每页 50 篇读完当前作者的文章，按分类 slug 优先、名称兜底校验现有分类。
全部稿件预检完成后才开始新建：同 slug、正文一致时跳过；正文不同则在写入前报冲突，不更新既有文章。
新建后核对响应和重新读取的正文、标题、slug、分类及发布状态。遇到失败立即停止，报告保留已创建及待处理记录。
POST 不自动重试，避免连接失败时重复提交；再次运行会重新读取作者文章并跳过已经成功创建的内容。
应由一个发布进程执行本批导入，避免现有 API 自动改写冲突 slug 时出现并发竞争。

JSON 报告仅包含 slug、标题、正文校验值、分类、文章 ID 和操作状态，不包含正文或认证信息。
修改稿件后需同步更新 manifest 中的 SHA256 校验值，再执行导入计划。
