import DOMPurify from 'dompurify'
import { mediaUrl } from './paths'
import hljs from 'highlight.js/lib/core'
import { marked } from 'marked'

/*
 * 按需注册语言，而不是引 highlight.js 的全量包（约 900KB）或 common 包（约 250KB）。
 * 下面这些覆盖了技术博客的绝大多数代码块，编译后只占几十 KB。
 */
import bash from 'highlight.js/lib/languages/bash'
import c from 'highlight.js/lib/languages/c'
import cpp from 'highlight.js/lib/languages/cpp'
import csharp from 'highlight.js/lib/languages/csharp'
import css from 'highlight.js/lib/languages/css'
import diff from 'highlight.js/lib/languages/diff'
import dockerfile from 'highlight.js/lib/languages/dockerfile'
import go from 'highlight.js/lib/languages/go'
import ini from 'highlight.js/lib/languages/ini'
import java from 'highlight.js/lib/languages/java'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import markdown from 'highlight.js/lib/languages/markdown'
import php from 'highlight.js/lib/languages/php'
import python from 'highlight.js/lib/languages/python'
import ruby from 'highlight.js/lib/languages/ruby'
import rust from 'highlight.js/lib/languages/rust'
import sql from 'highlight.js/lib/languages/sql'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import yaml from 'highlight.js/lib/languages/yaml'

const LANGUAGES = {
  bash,
  c,
  cpp,
  csharp,
  css,
  diff,
  dockerfile,
  go,
  ini,
  java,
  javascript,
  json,
  markdown,
  php,
  python,
  ruby,
  rust,
  sql,
  typescript,
  xml,
  yaml,
}

Object.entries(LANGUAGES).forEach(([name, definition]) => hljs.registerLanguage(name, definition))

/** Markdown 里常见的别名，让 ```ts / ```html / ```sh 都能命中高亮 */
const ALIASES = {
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  html: 'xml',
  vue: 'xml',
  svg: 'xml',
  shell: 'bash',
  sh: 'bash',
  zsh: 'bash',
  console: 'bash',
  yml: 'yaml',
  py: 'python',
  rs: 'rust',
  golang: 'go',
  'c#': 'csharp',
  'c++': 'cpp',
  cs: 'csharp',
  md: 'markdown',
  jsonc: 'json',
  psql: 'sql',
  postgres: 'sql',
  toml: 'ini',
  conf: 'ini',
  env: 'ini',
}

export function normalizeLanguage(raw) {
  const key = (raw || '').trim().toLowerCase()
  if (!key) return ''
  const target = ALIASES[key] || key
  return hljs.getLanguage(target) ? target : ''
}

marked.setOptions({ gfm: true, breaks: true })

/**
 * Markdown -> 安全 HTML。
 *
 * marked 只负责解析，消毒交给 DOMPurify 的白名单。
 * 代码高亮**不在这里做** —— 它在 DOM 落地之后单独跑，
 * 这样就不需要覆写 marked 的 renderer（那套签名在每个大版本里都改过）。
 */
export function renderMarkdown(markdown) {
  const raw = marked.parse(markdown || '', { async: false })
  const safe = DOMPurify.sanitize(raw, {
    ADD_ATTR: ['target', 'rel'],
    FORBID_TAGS: ['iframe', 'form', 'input', 'button'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'style'],
  })
  const document = new DOMParser().parseFromString(safe, 'text/html')
  document.querySelectorAll('img[src], a[href]').forEach((element) => {
    const attribute = element.tagName === 'IMG' ? 'src' : 'href'
    const value = element.getAttribute(attribute)
    if (value.startsWith('/uploads/') || value.startsWith('/images/')) {
      element.setAttribute(attribute, mediaUrl(value))
    }
    if (element.tagName === 'IMG') {
      element.setAttribute('referrerpolicy', 'no-referrer')
    }
    if (element.tagName === 'A' && element.getAttribute('target') === '_blank') {
      element.setAttribute('rel', 'noopener noreferrer')
    }
  })
  return document.body.innerHTML
}

/**
 * 代码高亮：针对已经在 DOM 里的节点执行。
 *
 * 不用 hljs.highlightElement（它会自己读 class，遇到未注册的语言会在控制台告警），
 * 而是先归一化语言名再手动 highlight，未注册的语言静默降级为纯文本。
 */
export function highlightAll(root) {
  root.querySelectorAll('pre code').forEach((el) => {
    if (el.dataset.highlighted === 'yes') return
    const declared = /(?:^|\s)language-([\w+#.-]+)/.exec(el.className)?.[1] || ''
    const lang = normalizeLanguage(declared)
    try {
      if (lang) {
        // hljs.highlight 会对源码做 HTML 转义，输出可以安全写进 innerHTML
        el.innerHTML = hljs.highlight(el.textContent || '', {
          language: lang,
          ignoreIllegals: true,
        }).value
      }
      el.classList.add('hljs')
    } catch {
      el.classList.add('hljs')
    }
    el.dataset.highlighted = 'yes'
  })
}

let codeBlockId = 0

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return
    }
  } catch {
    // HTTP 部署和浏览器权限限制都可能禁用 Clipboard API，继续尝试选区复制。
  }
  const previous = document.activeElement
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'
  document.body.appendChild(ta)
  try {
    ta.select()
    if (!document.execCommand('copy')) throw new Error('copy unavailable')
  } finally {
    ta.remove()
    if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
  }
}

/** 给每个代码块套上语言、折叠与复制操作，源码始终保留在 DOM 中。 */
export function decorateCodeBlocks(root) {
  root.querySelectorAll('pre').forEach((pre) => {
    if (pre.parentElement?.classList.contains('code-block')) return
    const code = pre.querySelector('code')
    if (!code) return

    const declared = /(?:^|\s)language-([\w+#.-]+)/.exec(code.className)?.[1] || ''
    const lang = normalizeLanguage(declared) || declared || 'text'

    const wrap = document.createElement('div')
    wrap.className = 'code-block'

    const bar = document.createElement('div')
    bar.className = 'code-block__bar'

    const label = document.createElement('span')
    label.className = 'code-block__lang'
    label.textContent = lang

    const actions = document.createElement('div')
    actions.className = 'code-block__actions'
    const toggle = document.createElement('button')
    toggle.type = 'button'
    toggle.className = 'code-block__toggle'
    toggle.textContent = '收起'
    toggle.setAttribute('aria-expanded', 'true')
    pre.id = `code-block-${++codeBlockId}`
    toggle.setAttribute('aria-controls', pre.id)
    toggle.addEventListener('click', () => {
      pre.hidden = !pre.hidden
      toggle.textContent = pre.hidden ? '展开' : '收起'
      toggle.setAttribute('aria-expanded', String(!pre.hidden))
    })

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'code-block__copy'
    btn.textContent = '复制'
    btn.setAttribute('aria-live', 'polite')
    btn.addEventListener('click', async () => {
      const text = code.textContent || ''
      try {
        await copyText(text)
        btn.textContent = '已复制'
      } catch {
        btn.textContent = '复制失败'
      }
      window.setTimeout(() => {
        btn.textContent = '复制'
      }, 1500)
    })

    actions.append(toggle, btn)
    bar.append(label, actions)
    // 先把外壳插到 pre 的位置，再把 pre 移进去，避免重排时丢内容
    pre.replaceWith(wrap)
    wrap.append(bar, pre)
  })
}

/** 从已渲染的 DOM 里抽目录，不需要第二套解析器 */
export function buildToc(root) {
  const items = []
  root.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((el, i) => {
    const id = `sec-${i + 1}`
    el.id = id
    items.push({
      id,
      text: (el.textContent || '').trim(),
      level: Number(el.tagName.slice(1)),
    })
  })
  return items
}

/**
 * 收尾处理：
 * - 图片懒加载
 * - 外链补 target / rel
 * - 去掉 javascript: 伪协议链接（消毒器之外再兜一道）
 */
export function finalizeContent(root) {
  root.querySelectorAll('img').forEach((img) => {
    img.loading = 'lazy'
    img.decoding = 'async'
    if (!img.alt) img.alt = ''
  })

  root.querySelectorAll('a[href]').forEach((a) => {
    const href = a.getAttribute('href') || ''
    if (/^https?:\/\//i.test(href) && !href.startsWith(window.location.origin)) {
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
    }
  })

  root.querySelectorAll('a[href^="javascript:"]').forEach((a) => {
    a.removeAttribute('href')
  })
}
