import { DEFAULT_ABOUT } from '@/composables/useSiteSettings'

// Match only the original demo seed; authored Markdown stays intact.
const legacyAbout =
  '## 关于这个博客\n\n这是在 `E:\\demo\\test1` 里重构出来的三模块版本：**前端 / 后端 / 数据库** 各自独立。\n\n### 技术栈\n\n| 模块 | 选型 |\n|---|---|\n| 前端 | React 19 + TypeScript + Vite |\n| 后端 | Spring Boot 3.2 + MyBatis-Plus |\n| 数据库 | MySQL 8 |\n\n### 和上一版的区别\n\n上一版没有自建后端，前端直接读写云服务的数据库与对象存储，安全依赖数据库的行级安全策略。这一版把逻辑收回服务层：鉴权、归属校验、文件上传都在后端完成，数据库回归它本来的角色。\n\n### 内容怎么来的\n\n文章由登录后的作者在工作台里写作发布。访客可以直接浏览已发布的文章、按标签筛选、搜索关键词，不需要登录。图片和附件通过后端的静态资源映射直接对外，匿名访客也能看到。\n\n> 站点信息与这段关于页的正文，都可以在「工作台 → 站点设置」里用 Markdown 改写。'
const normalized = (value) =>
  String(value || '')
    .replace(/\r\n/g, '\n')
    .trim()

export function resolvedAboutMarkdown(value) {
  const text = normalized(value)
  return !text || text === normalized(legacyAbout) ? DEFAULT_ABOUT : String(value)
}
