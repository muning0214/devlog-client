// Imports reviewed repository manuscripts through the existing author API.
// The default plan is local-only; --apply is required for any HTTP request.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')

const repoRoot = path.resolve(__dirname, '..')
const contentRoot = path.join(repoRoot, 'content')
const manifestFile = path.join(contentRoot, 'import-20261211.json')
const normalizeContent = value => value.replace(/\r\n/g, '\n')
const hash = value => crypto.createHash('sha256').update(value).digest('hex')
let report = { mode: 'plan', status: 'pending', manifest: 'content/import-20261211.json', results: [] }
let reportFile

function fail(message) { throw new Error(message) }
function options(argv) {
  const result = { apply: false, dryRun: false, base: process.env.DEVLOG_URL || '' }
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i]
    if (flag === '--apply') result.apply = true
    else if (flag === '--dry-run') result.dryRun = true
    else if (flag === '--help' || flag === '-h') result.help = true
    else if (flag === '--base' || flag === '--report') {
      const value = argv[++i]
      if (!value || value.startsWith('--')) fail(`Missing value for ${flag}`)
      result[flag.slice(2)] = value
    } else if (flag.startsWith('--base=')) result.base = flag.slice(7)
    else if (flag.startsWith('--report=')) result.report = flag.slice(9)
    else fail('Unknown argument; use --help')
  }
  if (result.apply && result.dryRun) fail('--apply and --dry-run cannot be combined')
  return result
}

function readManifest() {
  let manifest
  try { manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8').replace(/^\uFEFF/, '')) }
  catch { fail('Unable to read the content manifest JSON') }
  if (manifest.version !== 1 || !Array.isArray(manifest.articles) || !manifest.articles.length) fail('Invalid or empty content manifest')
  const seen = new Set()
  return manifest.articles.map(entry => {
    if (!entry || typeof entry.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.slug) || entry.slug.length > 160) fail('Invalid article slug in manifest')
    if (seen.has(entry.slug)) fail(`Duplicate manifest slug: ${entry.slug}`)
    seen.add(entry.slug)
    if (typeof entry.title !== 'string' || !entry.title.trim() || entry.title.length > 200) fail(`Invalid title: ${entry.slug}`)
    if (typeof entry.summary !== 'string' || entry.summary.length > 500) fail(`Invalid summary: ${entry.slug}`)
    if (!Array.isArray(entry.tags) || entry.tags.some(tag => typeof tag !== 'string' || !tag.trim() || tag.length > 60)) fail(`Invalid tags: ${entry.slug}`)
    if (!entry.category || typeof entry.category.slug !== 'string' || typeof entry.category.name !== 'string') fail(`Missing category mapping: ${entry.slug}`)
    if (typeof entry.file !== 'string' || !entry.file.endsWith('.md')) fail(`Invalid Markdown file: ${entry.slug}`)
    const file = path.resolve(contentRoot, entry.file)
    const relative = path.relative(contentRoot, file)
    if (relative.startsWith('..' + path.sep) || path.isAbsolute(relative) || relative === '..') fail(`Markdown path escapes content directory: ${entry.slug}`)
    let content
    try {
      const realRelative = path.relative(fs.realpathSync(contentRoot), fs.realpathSync(file))
      if (realRelative.startsWith('..' + path.sep) || path.isAbsolute(realRelative) || realRelative === '..') fail('Unsafe content symlink')
      content = normalizeContent(fs.readFileSync(file, 'utf8'))
    } catch { fail(`Unable to read safe Markdown file: ${entry.slug}`) }
    if (!content.trim() || /\{\{IMG\d+\}\}/.test(content)) fail(`Empty content or unresolved image placeholder: ${entry.slug}`)
    if (entry.content_sha256 !== hash(content)) fail(`Content checksum differs; review and update manifest before import: ${entry.slug}`)
    return { ...entry, content }
  })
}

function baseUrl(raw, required) {
  if (!raw) {
    if (required) fail('--apply requires --base or DEVLOG_URL')
    return null
  }
  let url
  try { url = new URL(raw) } catch { fail('Invalid base URL') }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) fail('Base URL must use HTTP(S), without credentials, query, or fragment')
  return url.toString().replace(/\/+$/, '')
}

function safeItem(entry, action) {
  return { slug: entry.slug, title: entry.title, action, content_sha256: hash(entry.content) }
}

function requestClient(base) {
  return async (endpoint, { method = 'GET', token, body } = {}) => {
    const headers = { Accept: 'application/json' }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    if (token) headers.Authorization = `Bearer ${token}`
    let response
    try {
      response = await fetch(base + '/api' + endpoint, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body),
        redirect: 'error', signal: AbortSignal.timeout(30000),
      })
    } catch { fail(`API ${method} ${endpoint} could not complete; no automatic retry was made`) }
    if (!response.ok) fail(`API ${method} ${endpoint} returned HTTP ${response.status}`)
    let envelope
    try { envelope = await response.json() } catch { fail(`API ${endpoint} did not return JSON`) }
    if (envelope?.code !== 200) fail(`API ${method} ${endpoint} reported a business error`)
    return envelope.data
  }
}

async function authenticate(request) {
  let token = (process.env.DEVLOG_TOKEN || '').trim().replace(/^Bearer\s+/i, '')
  if (!token) {
    const email = process.env.DEVLOG_ADMIN_EMAIL
    const password = process.env.DEVLOG_ADMIN_PASSWORD
    if (!email || !password) fail('--apply requires DEVLOG_TOKEN or DEVLOG_ADMIN_EMAIL and DEVLOG_ADMIN_PASSWORD')
    const login = await request('/auth/login', { method: 'POST', body: { email, password } })
    if (typeof login?.token !== 'string' || !login.token.trim()) fail('Login response has no token')
    token = login.token.trim()
  }
  if (/[\r\n]/.test(token)) fail('Invalid token format')
  const user = await request('/auth/me', { token })
  if (!['AUTHOR', 'ADMIN'].includes(user?.role)) fail('The authenticated account cannot create articles')
  return token
}

async function authorArticles(request, token) {
  const all = []
  const ids = new Set()
  for (let page = 1; page <= 10000; page++) {
    const data = await request(`/author/articles?page=${page}&size=50`, { token })
    if (!Array.isArray(data?.list)) fail('Author article page has no list')
    for (const article of data.list) {
      if (!Number.isSafeInteger(article.id) || article.id <= 0 || typeof article.slug !== 'string' || ids.has(article.id)) fail('Author pagination returned an invalid or repeated article')
      ids.add(article.id)
      all.push(article)
    }
    const totalPages = Number(data.total_pages)
    if ((Number.isSafeInteger(totalPages) && page >= totalPages) || data.list.length < 50) return all
  }
  fail('Author pagination exceeded the safe limit; nothing was written')
}

function resolveCategory(expected, categories) {
  const slugMatches = categories.filter(category => category.slug === expected.slug)
  const matches = slugMatches.length ? slugMatches : categories.filter(category => category.name === expected.name)
  if (matches.length !== 1 || !Number.isSafeInteger(matches[0].id) || matches[0].id <= 0) fail(`Category cannot be resolved uniquely: ${expected.slug}`)
  const match = matches[0]
  if (expected.id !== undefined && match.id !== expected.id) fail(`Category ID differs from the reviewed mapping: ${expected.slug}`)
  return match
}

function validateSaved(saved, entry, categoryId) {
  if (!Number.isSafeInteger(saved?.id) || saved.id <= 0 || saved.slug !== entry.slug || saved.title !== entry.title || saved.status !== 'published' || saved.category_id !== categoryId || typeof saved.content !== 'string' || normalizeContent(saved.content) !== entry.content) fail(`Created article did not match the reviewed payload: ${entry.slug}`)
}

function emit() {
  report.counts = report.results.reduce((counts, item) => {
    counts[item.action] = (counts[item.action] || 0) + 1
    return counts
  }, {})
  const text = JSON.stringify(report, null, 2) + '\n'
  if (reportFile) {
    fs.mkdirSync(path.dirname(reportFile), { recursive: true })
    fs.writeFileSync(reportFile, text)
  }
  process.stdout.write(text)
}

async function main() {
  const opts = options(process.argv.slice(2))
  if (opts.help) {
    process.stdout.write('Usage: node tools/import-markdown.cjs [--dry-run] [--base URL] [--report FILE]\n       node tools/import-markdown.cjs --apply --base URL [--report FILE]\n\nDefault: validate and plan locally; no network or writes.\nApply credentials: DEVLOG_TOKEN, or DEVLOG_ADMIN_EMAIL and DEVLOG_ADMIN_PASSWORD.\nBase URL may also be supplied with DEVLOG_URL.\n')
    return
  }
  reportFile = opts.report ? path.resolve(opts.report) : undefined
  const base = baseUrl(opts.base, opts.apply)
  report.mode = opts.apply ? 'apply' : 'plan'
  report.base = base
  const articles = readManifest()
  report.results = articles.map(entry => safeItem(entry, 'planned'))
  if (!opts.apply) {
    report.status = 'planned'
    report.note = 'Local validation only; no API requests were made. --apply performs authenticated preflight and creates missing articles.'
    emit()
    return
  }
  const request = requestClient(base)
  const token = await authenticate(request)
  const [existing, categories] = await Promise.all([authorArticles(request, token), request('/categories')])
  if (!Array.isArray(categories)) fail('Category API did not return a list')
  const bySlug = new Map(existing.map(article => [article.slug, article]))
  const preflight = []
  for (const entry of articles) {
    const category = resolveCategory(entry.category, categories)
    const row = bySlug.get(entry.slug)
    const item = safeItem(entry, row ? 'skipped' : 'pending')
    item.category_id = category.id
    if (row) {
      const detail = await request(`/author/articles/${row.id}`, { token })
      item.id = row.id
      item.existing_status = detail?.status
      if (typeof detail?.content !== 'string' || normalizeContent(detail.content) !== entry.content) item.action = 'conflict'
    }
    preflight.push({ entry, category, item })
  }
  report.results = preflight.map(plan => plan.item)
  if (preflight.some(plan => plan.item.action === 'conflict')) fail('Existing slugs contain different Markdown; no articles were created or updated')
  for (const { entry, category, item } of preflight) {
    if (item.action === 'skipped') continue
    const payload = {
      title: entry.title, slug: entry.slug, summary: entry.summary, content: entry.content,
      cover_path: '', category_id: category.id, allow_comments: true,
      status: 'published', featured: false, tags: entry.tags, attachments: [],
    }
    // POST is intentionally never retried: after a connection failure, rerun the
    // tool so author-list preflight can discover any successfully committed row.
    item.action = 'creating'
    const saved = await request('/author/articles', { method: 'POST', token, body: payload })
    item.action = 'created_unverified'
    if (Number.isSafeInteger(saved?.id)) item.id = saved.id
    validateSaved(saved, entry, category.id)
    const verified = await request(`/author/articles/${saved.id}`, { token })
    validateSaved(verified, entry, category.id)
    item.action = 'created'
  }
  report.status = 'complete'
  emit()
}

main().catch(error => {
  report.status = 'failed'
  report.error = error instanceof Error ? error.message : 'Import failed'
  try { emit() } catch { process.stderr.write('Unable to write the safe import report\n') }
  process.exitCode = 1
})
