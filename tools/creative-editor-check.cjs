// Regression checks for ArticleEdit's real script-setup logic, with Vue reactivity.
// Only API/router/lifecycle boundaries are fixtures. No server, credentials or network.
// Run with Node 22: node tools/creative-editor-check.cjs
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { pathToFileURL } = require('node:url')
const { parse, compileScript } = require('@vue/compiler-sfc')
const vue = require('vue')

const root = path.resolve(__dirname, '..')
const filename = path.join(root, 'src/views/admin/ArticleEdit.vue')
const { descriptor, errors } = parse(fs.readFileSync(filename, 'utf8'), { filename })
assert.deepEqual(errors, [], 'ArticleEdit must parse before checking its workflow')
const compiled = compileScript(descriptor, { id: 'creative-editor-regression' })
// Use the compiler AST rather than rewriting imports with a text pattern.
const source = compiled.scriptSetupAst
  .filter((node) => node.type === 'ImportDeclaration')
  .sort((a, b) => b.start - a.start)
  .reduce(
    (script, node) => script.slice(0, node.start) + '\n' + script.slice(node.end),
    descriptor.scriptSetup.content,
  )

const clone = (value) => JSON.parse(JSON.stringify(value))
const checks = []
const fixtures = []
const defer = () => {
  let resolve
  const promise = new Promise((done) => {
    resolve = done
  })
  return { promise, resolve }
}
const forbiddenNetwork = () => {
  throw new Error('Network is forbidden in this check')
}

async function settleUntil(predicate, label) {
  for (let attempt = 0; attempt < 50; attempt++) {
    if (predicate()) return
    await vue.nextTick()
    await Promise.resolve()
  }
  assert.fail('Workflow did not reach: ' + label)
}

async function main() {
  const creative = await import(pathToFileURL(path.join(root, 'src/utils/creative.js')).href)
  const format = await import(pathToFileURL(path.join(root, 'src/utils/format.js')).href)

  function createFixture(options = {}) {
    const mounted = []
    const calls = []
    const notices = []
    const replacements = []
    const dialogs = []
    const guards = {}
    const events = new Map()
    const createGate = options.slowCreate ? defer() : null
    const updateGate = options.slowUpdate ? defer() : null
    const linkGate = options.slowLink ? defer() : null
    const card = {
      id: 9,
      title: '从文件分享开始',
      note: '先落盘，再交给系统。',
      stage: 'question',
      article_id: null,
      article_title: null,
      review_at: options.reviewAt || null,
    }
    const existingArticle = {
      id: 22,
      title: '已有文章',
      content: '原有正文',
      slug: 'existing',
      status: 'draft',
      tags: [],
      attachments: [],
    }
    const storedArticles = new Map()
    if (options.existing) storedArticles.set(22, clone(existingArticle))
    const route = vue.reactive({
      params: options.existing ? { id: '22' } : {},
      query: options.noCreative ? {} : { creative: '9', ref: 'creative-space' },
    })
    function savedArticle(id, snapshot) {
      const saved = { id, ...snapshot, slug: snapshot.slug || 'generated-by-server' }
      storedArticles.set(id, clone(saved))
      return clone(saved)
    }
    const context = {
      computed: vue.computed,
      nextTick: vue.nextTick,
      reactive: vue.reactive,
      ref: vue.ref,
      watch: vue.watch,
      onMounted: (callback) => mounted.push(callback),
      onUnmounted: () => {},
      onBeforeRouteLeave: (callback) => {
        guards.leave = callback
      },
      onBeforeRouteUpdate: (callback) => {
        guards.update = callback
      },
      useRoute: () => route,
      useRouter: () => ({
        replace: async (value) => {
          replacements.push(clone(value))
        },
      }),
      useSiteSettings: () => ({ site: vue.ref({ site_name: 'DevLog' }) }),
      useDocumentTitle: () => {},
      fetchCategories: async () => [],
      fetchMyArticleById: async (id) => {
        const saved = storedArticles.get(Number(id))
        assert.ok(saved, 'Fixture article must exist')
        return clone(saved)
      },
      fetchCreativeCards: async () => {
        calls.push({ method: 'READ_CARDS' })
        if (options.cardFails) throw new Error('Card service unavailable')
        return options.missingCard ? [] : [clone(card)]
      },
      createArticle: async (payload) => {
        const snapshot = clone(payload)
        // Keep the actual argument too: it must not alias later form-array mutations.
        calls.push({ method: 'POST', payload })
        if (options.saveFails) throw new Error('Article save unavailable')
        if (createGate) await createGate.promise
        return savedArticle(123, snapshot)
      },
      updateArticle: async (id, payload) => {
        assert.ok(storedArticles.has(Number(id)), 'Updates must target an existing fixture article')
        const snapshot = clone(payload)
        calls.push({ method: 'PUT', id, payload })
        if (options.saveFails) throw new Error('Article save unavailable')
        if (updateGate) await updateGate.promise
        return savedArticle(Number(id), snapshot)
      },
      updateCreativeCard: async (id, payload) => {
        calls.push({ method: 'LINK_CARD', id, payload })
        if (options.linkFails) throw new Error('Card link unavailable')
        if (linkGate) await linkGate.promise
        Object.assign(card, clone(payload), {
          article_title: storedArticles.get(Number(payload.article_id))?.title || null,
        })
        return clone(card)
      },
      creativePayload: creative.creativePayload,
      defaultReviewAt: creative.defaultReviewAt,
      estimateReadingMinutes: format.estimateReadingMinutes,
      formatBytes: format.formatBytes,
      slugify: format.slugify,
      uploadFile: forbiddenNetwork,
      Modal: {
        confirm: (options) => {
          dialogs.push(options)
        },
      },
      message: Object.fromEntries(
        ['success', 'warning', 'error'].map((kind) => [
          kind,
          (text) => {
            notices.push({ kind, text })
          },
        ]),
      ),
      window: {
        addEventListener: (name, callback) => events.set(name, callback),
        removeEventListener: (name) => events.delete(name),
        fetch: forbiddenNetwork,
      },
      fetch: forbiddenNetwork,
      XMLHttpRequest: forbiddenNetwork,
      WebSocket: forbiddenNetwork,
    }
    vm.createContext(context)
    const scope = vue.effectScope()
    scope.run(() =>
      vm.runInContext(
        source +
          '\nglobalThis.editor = { form, dirty, loading, error, saving, save, articleId, creativeWarning };',
        context,
        {
          filename,
          timeout: 2000,
        },
      ),
    )
    const fixture = {
      editor: context.editor,
      calls,
      notices,
      replacements,
      dialogs,
      guards,
      events,
      storedArticles,
      createGate,
      updateGate,
      linkGate,
      mount: async () => {
        for (const callback of mounted) await callback()
        await vue.nextTick()
      },
      stop: () => scope.stop(),
    }
    fixtures.push(fixture)
    return fixture
  }

  const fresh = createFixture({ slowCreate: true })
  await fresh.mount()
  assert.equal(fresh.editor.form.title, '从文件分享开始')
  assert.ok(fresh.editor.form.content.includes('先落盘，再交给系统。'))
  assert.equal(fresh.editor.dirty.value, true)
  checks.push('creative title/note prefill remains unsaved')

  fresh.editor.form.tags.push('snapshot-tag')
  fresh.editor.form.attachments.push({ name: 'before.txt', path: 'attachments/before.txt' })
  const firstSave = fresh.editor.save('draft')
  await settleUntil(
    () => fresh.calls.some((call) => call.method === 'POST'),
    'first create request',
  )
  const post = fresh.calls.find((call) => call.method === 'POST')
  fresh.editor.form.content += '\n请求等待期间继续输入'
  fresh.editor.form.slug = 'later-user-slug'
  fresh.editor.form.status = 'published'
  fresh.editor.form.tags.push('later-tag')
  fresh.editor.form.attachments[0].name = 'later-name.txt'
  await fresh.editor.save('published')
  assert.equal(fresh.calls.filter((call) => call.method === 'POST').length, 1)
  fresh.createGate.resolve()
  await firstSave
  assert.equal(post.payload.tags.length, 1)
  assert.equal(post.payload.attachments[0].name, 'before.txt')
  assert.equal(fresh.editor.dirty.value, true)
  assert.equal(fresh.editor.form.slug, 'later-user-slug')
  assert.equal(fresh.editor.form.status, 'published')
  assert.notEqual(fresh.storedArticles.get(123).content, fresh.editor.form.content)
  assert.equal(fresh.replacements.length, 0)
  assert.equal(fresh.editor.articleId.value, 123)
  checks.push('slow create preserves later input, slug/status and nested arrays')

  const leave = fresh.guards.leave()
  assert.equal(fresh.dialogs.length, 1)
  fresh.dialogs[0].onCancel()
  assert.equal(await leave, false)
  let unloadPrevented = false
  const unloadEvent = {
    preventDefault: () => {
      unloadPrevented = true
    },
  }
  fresh.events.get('beforeunload')(unloadEvent)
  assert.equal(unloadPrevented, true)
  checks.push('unsaved slow-save input retains route/unload protection')

  await fresh.editor.save('published')
  assert.equal(fresh.calls.filter((call) => call.method === 'POST').length, 1)
  assert.equal(fresh.calls.filter((call) => call.method === 'PUT').length, 1)
  assert.equal(fresh.calls.find((call) => call.method === 'PUT').id, 123)
  assert.equal(fresh.editor.dirty.value, false)
  assert.equal(fresh.storedArticles.get(123).content, fresh.editor.form.content)
  assert.equal(fresh.replacements.length, 1)
  assert.equal(fresh.replacements[0].params.id, 123)
  assert.equal(fresh.replacements[0].query.creative, '9')
  assert.equal(fresh.replacements[0].query.ref, 'creative-space')
  checks.push('retry updates the same article then redirects with creative context')

  const finalLink = fresh.calls.filter((call) => call.method === 'LINK_CARD').at(-1)
  assert.equal(finalLink.payload.article_id, 123)
  assert.equal(finalLink.payload.stage, 'revisit')
  assert.match(finalLink.payload.review_at, /^\d{4}-\d{2}-\d{2} 20:00:00$/)
  const reviewDelay =
    Date.parse(finalLink.payload.review_at.replace(' ', 'T') + '+08:00') - Date.now()
  assert.ok(reviewDelay > 13 * 86400000 && reviewDelay < 16 * 86400000)
  checks.push('published article links a real future revisit date')

  const existing = createFixture({ existing: true, slowUpdate: true })
  await existing.mount()
  assert.equal(existing.editor.form.title, '已有文章')
  assert.equal(existing.editor.form.content, '原有正文')
  existing.editor.form.content += '\n提交的改动'
  const updating = existing.editor.save('draft')
  await settleUntil(
    () => existing.calls.some((call) => call.method === 'PUT'),
    'existing update request',
  )
  existing.editor.form.content += '\n随后输入的内容'
  existing.updateGate.resolve()
  await updating
  assert.equal(existing.editor.dirty.value, true)
  assert.notEqual(existing.storedArticles.get(22).content, existing.editor.form.content)
  assert.equal(existing.replacements.length, 0)
  checks.push('existing article is not overwritten by prefill or slow-save response')

  const linkFailure = createFixture({ linkFails: true })
  await linkFailure.mount()
  await linkFailure.editor.save('draft')
  assert.ok(linkFailure.storedArticles.has(123))
  assert.ok(linkFailure.notices.some((notice) => notice.kind === 'success'))
  assert.ok(linkFailure.notices.some((notice) => notice.kind === 'warning'))
  assert.equal(linkFailure.notices.filter((notice) => notice.kind === 'error').length, 0)
  assert.equal(linkFailure.editor.error.value, '')
  assert.equal(linkFailure.editor.dirty.value, false)
  checks.push('card-link failure does not misreport successful article save')

  const readFailure = createFixture({ cardFails: true })
  await readFailure.mount()
  assert.equal(readFailure.editor.loading.value, false)
  assert.equal(readFailure.editor.error.value, '')
  assert.ok(readFailure.editor.creativeWarning.value)
  readFailure.editor.form.title = '独立继续写'
  readFailure.editor.form.content = '卡片暂时不可用，文章仍可以保存。'
  await readFailure.editor.save('draft')
  assert.ok(readFailure.storedArticles.has(123))
  assert.equal(readFailure.notices.filter((notice) => notice.kind === 'error').length, 0)
  checks.push('card-read failure leaves an independently savable article editor')

  const delayedLink = createFixture({ slowLink: true })
  await delayedLink.mount()
  const pendingLink = delayedLink.editor.save('draft')
  await settleUntil(
    () => delayedLink.calls.some((call) => call.method === 'LINK_CARD'),
    'card association request',
  )
  delayedLink.editor.form.content += '\n关联等待期间继续写'
  await vue.nextTick()
  delayedLink.linkGate.resolve()
  await pendingLink
  assert.equal(delayedLink.editor.dirty.value, true)
  assert.equal(delayedLink.replacements.length, 0)
  checks.push('typing during card association cannot trigger editor remount')

  const chosenReview = '2027-05-10 20:00:00'
  const preservedReview = createFixture({ reviewAt: chosenReview })
  await preservedReview.mount()
  await preservedReview.editor.save('published')
  assert.equal(
    preservedReview.calls.find((call) => call.method === 'LINK_CARD').payload.review_at,
    chosenReview,
  )
  const draft = createFixture({ reviewAt: chosenReview })
  await draft.mount()
  await draft.editor.save('draft')
  const draftLink = draft.calls.find((call) => call.method === 'LINK_CARD')
  assert.equal(draftLink.payload.stage, 'writing')
  assert.equal(draftLink.payload.review_at, null)
  checks.push('user revisit dates are preserved on publish and cleared for draft')

  const saveFailure = createFixture({ saveFails: true })
  await saveFailure.mount()
  await saveFailure.editor.save('draft')
  assert.equal(saveFailure.editor.dirty.value, true)
  assert.equal(saveFailure.editor.saving.value, false)
  assert.equal(saveFailure.replacements.length, 0)
  assert.equal(saveFailure.calls.filter((call) => call.method === 'LINK_CARD').length, 0)
  assert.ok(saveFailure.notices.some((notice) => notice.kind === 'error'))
  checks.push('article failure preserves input and never advances the creative card')

  const plain = createFixture({ noCreative: true })
  await plain.mount()
  assert.equal(plain.calls.filter((call) => call.method === 'READ_CARDS').length, 0)
  await plain.editor.save('draft')
  assert.equal(plain.calls.filter((call) => call.method === 'POST').length, 0)
  plain.editor.form.title = '普通文章'
  plain.editor.form.content = '没有创作卡也可以照常写作。'
  await plain.editor.save('draft')
  assert.ok(plain.storedArticles.has(123))
  assert.equal(plain.calls.filter((call) => call.method === 'LINK_CARD').length, 0)
  checks.push('plain article creation and empty-field validation still work')

  console.log(JSON.stringify({ passed: checks.length, checks, realApiCalls: 0 }))
}

main()
  .catch((error) => {
    console.error(error.stack)
    process.exitCode = 1
  })
  .finally(() => {
    for (const fixture of fixtures) fixture.stop()
  })
