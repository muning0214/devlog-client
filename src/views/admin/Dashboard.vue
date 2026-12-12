<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { Modal, message } from 'ant-design-vue'
import { fetchMyArticlePage } from '@/api/article'
import { fetchAuthorStatistics } from '@/api/community'
import {
  createCreativeCard,
  deleteCreativeCard,
  fetchCreativeCards,
  updateCreativeCard,
} from '@/api/creative'
import { useUserStore } from '@/store/user'
import { useSiteSettings } from '@/composables/useSiteSettings'
import { useDocumentTitle } from '@/composables/useDocumentTitle'
import { formatDateShort, formatDateTime } from '@/utils/format'
import {
  CREATIVE_STAGES,
  creativePayload,
  defaultReviewAt,
  fromReviewInput,
  reviewIsDue,
  toReviewInput,
} from '@/utils/creative'
import AppIcon from '@/components/AppIcon.vue'
import '@/assets/creative-studio.css'

const store = useUserStore()
const { site } = useSiteSettings()
useDocumentTitle(computed(() => `创作航线 · ${site.value.site_name}`))
const cards = ref([]),
  statistics = ref(null),
  articles = ref([])
const loading = ref(true),
  cardError = ref(''),
  statisticsError = ref(''),
  articleError = ref('')
const busyIds = ref(new Set()),
  captureBusy = ref(false),
  modalBusy = ref(false)
const view = ref('all'),
  now = ref(Date.now()),
  dragging = ref(null),
  dropStage = ref('')
const captureTitle = ref(null),
  capture = reactive({ title: '', note: '' })
const editorOpen = ref(false),
  editingId = ref(null)
const edit = reactive({ title: '', note: '', stage: 'question', article_id: '', review_at: '' })
const prompts = [
  '今天卡住的那一步，你是怎样一点点跑通的？',
  '如果把三篇相关的经验连在一起，读者能解决什么完整问题？',
  '把一个“理所当然”的操作拆开，里面藏着哪些平台差异？',
  '你希望刚接触这个功能时，有人提前告诉你什么？',
  '哪一段代码值得配上一个可以动手玩的例子？',
  '回头看一篇旧文章，现在的你会补上什么？',
]
const promptIndex = ref(0),
  labelPortrait = ref(false),
  labelText = ref('一份看得见的经验')
const dueCards = computed(() =>
  cards.value.filter((card) => card.stage === 'revisit' && reviewIsDue(card.review_at, now.value)),
)
const visibleCards = computed(() => (view.value === 'due' ? dueCards.value : cards.value))
const lanes = computed(() =>
  CREATIVE_STAGES.map((stage) => ({
    ...stage,
    cards: visibleCards.value.filter((card) => card.stage === stage.value),
  })),
)
const recentArticles = computed(() =>
  [...articles.value]
    .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
    .slice(0, 3),
)
const printArticle = computed(() =>
  articles.value.find((article) => /蓝牙|打印/.test(article.title)),
)
const articleOptions = computed(() => {
  const options = [...articles.value]
  const current = cards.value.find((card) => card.id === editingId.value)
  if (current?.article_title && !options.some((article) => article.id === current.article_id))
    options.push({ id: current.article_id, title: current.article_title })
  return options
})
let generation = 0,
  timer
function upsert(card) {
  cards.value = [card, ...cards.value.filter((item) => item.id !== card.id)]
}
async function load() {
  const current = ++generation
  loading.value = true
  cardError.value = ''
  statisticsError.value = ''
  articleError.value = ''
  const results = await Promise.allSettled([
    fetchCreativeCards(),
    fetchAuthorStatistics(),
    fetchMyArticlePage({ size: 50 }),
  ])
  if (current !== generation) return
  if (results[0].status === 'fulfilled') cards.value = results[0].value
  else cardError.value = results[0].reason?.message || '创作卡片暂时没有靠岸，请再试一次。'
  if (results[1].status === 'fulfilled') statistics.value = results[1].value
  else statisticsError.value = '文章统计暂时不可用'
  if (results[2].status === 'fulfilled') articles.value = results[2].value.rows
  else articleError.value = '最近文章暂时不可用'
  loading.value = false
}
onMounted(() => {
  load()
  timer = window.setInterval(() => {
    now.value = Date.now()
  }, 60000)
})
onUnmounted(() => {
  generation++
  window.clearInterval(timer)
})
function focusCapture() {
  captureTitle.value?.scrollIntoView({
    block: 'center',
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  })
  captureTitle.value?.focus({ preventScroll: true })
}
async function captureIdea() {
  if (captureBusy.value || !capture.title.trim()) return
  const snapshot = { title: capture.title.trim(), note: capture.note.trim() }
  captureBusy.value = true
  try {
    upsert(
      await createCreativeCard({
        ...snapshot,
        stage: 'question',
        article_id: null,
        review_at: null,
      }),
    )
    if (capture.title.trim() === snapshot.title && capture.note.trim() === snapshot.note) {
      capture.title = ''
      capture.note = ''
    }
    view.value = 'all'
    message.success('灵感已收好，刷新后也会留在航线上')
  } catch (error) {
    message.error(error.message)
  } finally {
    captureBusy.value = false
  }
}
async function moveCard(card, stage) {
  if (busyIds.value.has(card.id) || card.stage === stage) return
  busyIds.value.add(card.id)
  try {
    const review = stage === 'revisit' ? card.review_at || defaultReviewAt() : null
    upsert(await updateCreativeCard(card.id, creativePayload(card, { stage, review_at: review })))
    message.success(
      stage === 'revisit'
        ? '已留待回访，可在卡片里调整日期'
        : `已移到${CREATIVE_STAGES.find((item) => item.value === stage).name}`,
    )
  } catch (error) {
    message.error(error.message)
  } finally {
    busyIds.value.delete(card.id)
  }
}
function startDrag(event, card) {
  if (busyIds.value.has(card.id) || event.target.closest('button,a')) {
    event.preventDefault()
    return
  }
  dragging.value = card.id
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('text/plain', String(card.id))
}
function finishDrag() {
  dragging.value = null
  dropStage.value = ''
}
function enterLane(stage) {
  if (dragging.value) dropStage.value = stage
}
function leaveLane(event) {
  if (event.currentTarget === event.target) dropStage.value = ''
}
function dropCard(stage) {
  const card = cards.value.find((item) => item.id === dragging.value)
  finishDrag()
  if (card) moveCard(card, stage)
}
function openCard(card) {
  editingId.value = card.id
  Object.assign(edit, {
    title: card.title,
    note: card.note || '',
    stage: card.stage,
    article_id: card.article_title ? String(card.article_id) : '',
    review_at: toReviewInput(card.review_at),
  })
  editorOpen.value = true
}
async function saveCard() {
  if (modalBusy.value) return
  if (!edit.title.trim()) {
    message.warning('给这张卡片起一个名字')
    return
  }
  modalBusy.value = true
  try {
    upsert(
      await updateCreativeCard(editingId.value, {
        title: edit.title.trim(),
        note: edit.note.trim(),
        stage: edit.stage,
        article_id: edit.article_id ? Number(edit.article_id) : null,
        review_at: edit.stage === 'revisit' ? fromReviewInput(edit.review_at) : null,
      }),
    )
    editorOpen.value = false
    message.success('这张创作卡已经收好')
  } catch (error) {
    message.error(error.message)
  } finally {
    modalBusy.value = false
  }
}
function removeCard(card) {
  Modal.confirm({
    title: '移除这张创作卡？',
    content: `「${card.title}」会从航线移除，关联文章会保留。`,
    okText: '移除卡片',
    cancelText: '保留',
    okType: 'danger',
    async onOk() {
      if (busyIds.value.has(card.id)) return
      busyIds.value.add(card.id)
      try {
        await deleteCreativeCard(card.id)
        cards.value = cards.value.filter((item) => item.id !== card.id)
        message.success('卡片已移除')
      } catch (error) {
        message.error(error.message)
        throw error
      } finally {
        busyIds.value.delete(card.id)
      }
    },
  })
}
async function revisitArticle(article) {
  if (captureBusy.value) return
  const existing = cards.value.find(
    (card) => card.article_id === article.id && card.stage === 'revisit',
  )
  if (existing) {
    openCard(existing)
    return
  }
  captureBusy.value = true
  try {
    upsert(
      await createCreativeCard({
        title: `回访：${article.title}`.slice(0, 160),
        note: '重新验证这篇文章中的方案，补充环境、截图或常见问题。',
        stage: 'revisit',
        article_id: article.id,
        review_at: defaultReviewAt(),
      }),
    )
    view.value = 'all'
    message.success('已加入回访，默认安排在两周后，可随时调整')
  } catch (error) {
    message.error(error.message)
  } finally {
    captureBusy.value = false
  }
}
function usePrompt() {
  capture.note = [capture.note, prompts[promptIndex.value]]
    .filter(Boolean)
    .join('\n')
    .slice(0, 4000)
  focusCapture()
}
</script>

<template>
  <div class="creative-studio">
    <header class="creative-heading">
      <div>
        <span class="creative-eyebrow">FROM A QUESTION TO A STORY</span>
        <h1>{{ store.state.user?.nickname || '作者' }}，让灵感有一条航线。</h1>
        <p>先记下一个问题，留下实验，再把经验讲给别人。</p>
      </div>
      <div class="creative-heading-actions">
        <button class="btn" @click="focusCapture"><AppIcon name="chat" :size="17" />记下灵感</button
        ><RouterLink class="btn btn--primary" :to="{ name: 'ArticleEdit' }"
          ><AppIcon name="edit" :size="17" />写新文章</RouterLink
        >
      </div>
    </header>
    <div class="creative-overview">
      <RouterLink class="creative-metric" :to="{ name: 'ArticleManager' }"
        ><AppIcon name="book" :size="20" /><strong>{{ statistics?.articles ?? '—' }}</strong
        ><span>篇文字，慢慢积累</span
        ><small
          >{{ statisticsError || `${statistics?.drafts ?? '—'} 篇草稿，等待下一句` }} →</small
        ></RouterLink
      >
      <button class="creative-metric" @click="view = 'all'">
        <AppIcon name="leaf" :size="20" /><strong>{{
          cardError || loading ? '—' : cards.length
        }}</strong
        ><span>张创作卡，留下思路</span><small>问题、实验、成文与回访 →</small>
      </button>
      <button
        class="creative-metric"
        :aria-pressed="view === 'due'"
        @click="view = view === 'due' ? 'all' : 'due'"
      >
        <AppIcon name="clock" :size="20" /><strong>{{
          cardError || loading ? '—' : dueCards.length
        }}</strong
        ><span>张卡片，到了回访时间</span><small>回头看看，方案是否依然有效 →</small>
      </button>
    </div>
    <div class="creative-workspace">
      <section class="creative-board-panel" aria-labelledby="creative-board-title">
        <div class="creative-panel-heading">
          <div>
            <span class="creative-eyebrow">YOUR CREATIVE ROUTE</span>
            <h2 id="creative-board-title">从一次踩坑，到一篇作品</h2>
            <p>拖动卡片或点击“下一站”，把每一次探索接下去。</p>
          </div>
          <div class="creative-view-switch" aria-label="创作卡片范围">
            <button :aria-pressed="view === 'all'" @click="view = 'all'">全部航线</button
            ><button :aria-pressed="view === 'due'" @click="view = 'due'">到期回访</button>
          </div>
        </div>
        <div v-if="loading" class="creative-inline-state" role="status">
          正在把你的灵感带回岸边…
        </div>
        <div v-else-if="cardError" class="creative-inline-state" role="alert">
          <p>{{ cardError }}</p>
          <button class="btn btn--sm" @click="load">重新加载卡片</button>
        </div>
        <div v-else-if="view === 'due' && !dueCards.length" class="creative-inline-state">
          <AppIcon name="clock" :size="30" />
          <h3>今天没有到期回访</h3>
          <p>把时间留给新的灵感，或为旧文章安排一次回访。</p>
          <button class="btn btn--sm" @click="view = 'all'">看看全部航线</button>
        </div>
        <div v-else class="creative-board">
          <section
            v-for="(lane, index) in lanes"
            :key="lane.value"
            class="creative-lane"
            :data-stage="lane.value"
            :class="{ 'is-drop-target': dropStage === lane.value }"
            :aria-labelledby="`lane-${lane.value}`"
            @dragover.prevent="enterLane(lane.value)"
            @dragleave="leaveLane"
            @drop.prevent="dropCard(lane.value)"
          >
            <div class="creative-lane-heading">
              <h3 :id="`lane-${lane.value}`">
                <AppIcon :name="lane.icon" :size="17" />{{ lane.name }}
              </h3>
              <span>{{ lane.cards.length }}</span>
            </div>
            <p class="creative-lane-hint">
              <span>0{{ index + 1 }}</span
              >{{ lane.hint }}
            </p>
            <div class="creative-lane-items">
              <article
                v-for="card in lane.cards"
                :key="card.id"
                class="creative-card"
                :class="{
                  'is-busy': busyIds.has(card.id),
                  'is-due': card.stage === 'revisit' && reviewIsDue(card.review_at, now),
                }"
                :draggable="!busyIds.has(card.id)"
                :aria-busy="busyIds.has(card.id)"
                @dragstart="startDrag($event, card)"
                @dragend="finishDrag"
              >
                <span class="creative-card-stage">{{
                  card.stage === 'revisit' && reviewIsDue(card.review_at, now)
                    ? '到了回访时间'
                    : lane.name === '回访'
                      ? '留给未来的自己'
                      : '留下一个值得展开的念头'
                }}</span>
                <h4>{{ card.title }}</h4>
                <p v-if="card.note">{{ card.note }}</p>
                <div class="creative-card-meta">
                  <span v-if="card.stage === 'revisit' && card.review_at"
                    ><AppIcon name="clock" :size="13" />{{
                      formatDateTime(card.review_at)
                    }}
                    北京时间</span
                  ><RouterLink
                    v-if="card.article_title"
                    :to="{
                      name: 'ArticleEdit',
                      params: { id: card.article_id },
                      query: { creative: card.id },
                    }"
                    ><AppIcon name="link" :size="13" />{{ card.article_title }}</RouterLink
                  ><span v-else-if="card.article_id">关联文章已不可用，可重新整理关联</span>
                </div>
                <div class="creative-card-actions">
                  <button
                    :disabled="busyIds.has(card.id)"
                    :aria-label="`整理卡片：${card.title}`"
                    @click="openCard(card)"
                  >
                    整理</button
                  ><button
                    :disabled="busyIds.has(card.id)"
                    :aria-label="`移除卡片：${card.title}`"
                    @click="removeCard(card)"
                  >
                    移除
                  </button>
                </div>
                <RouterLink
                  v-if="card.stage === 'writing' && !card.article_title"
                  class="creative-card-next"
                  :to="{ name: 'ArticleEdit', query: { creative: card.id } }"
                  ><AppIcon name="edit" :size="14" />带着灵感写文章</RouterLink
                >
                <button
                  class="creative-card-next"
                  :disabled="busyIds.has(card.id)"
                  :aria-label="`${card.title}：${lane.nextLabel}`"
                  @click="moveCard(card, lane.next)"
                >
                  {{ busyIds.has(card.id) ? '正在收好…' : lane.nextLabel
                  }}<AppIcon name="arrow" :size="14" />
                </button>
              </article>
              <div v-if="!lane.cards.length" class="creative-empty-lane">
                <AppIcon :name="lane.icon" :size="24" />
                <p>{{ lane.empty }}</p>
                <button v-if="lane.value === 'question'" @click="focusCapture">
                  记下第一句<AppIcon name="arrow" :size="14" />
                </button>
              </div>
            </div>
          </section>
        </div>
        <p class="creative-notice">
          每张卡片独立保存，可拖动，也能用按钮推进。回访时间统一使用北京时间。
        </p>
        <section class="creative-resume creative-resume--board">
          <div class="creative-panel-heading">
            <h2>从旧文，再长出一点新东西</h2>
            <RouterLink :to="{ name: 'ArticleManager' }" aria-label="管理全部文章"
              ><AppIcon name="arrow" :size="17"
            /></RouterLink>
          </div>
          <p v-if="articleError" class="creative-notice">{{ articleError }}</p>
          <ul v-else-if="recentArticles.length">
            <li v-for="article in recentArticles" :key="article.id">
              <RouterLink :to="{ name: 'ArticleEdit', params: { id: article.id } }">{{
                article.title
              }}</RouterLink
              ><span
                >{{ article.status === 'draft' ? '草稿' : '已发布' }} ·
                {{ formatDateShort(article.updated_at) }}</span
              ><button
                :disabled="captureBusy || !!cardError || loading"
                :aria-label="`安排回访：${article.title}`"
                @click="revisitArticle(article)"
              >
                加入回访<AppIcon name="clock" :size="13" />
              </button>
            </li>
          </ul>
          <p v-else-if="!loading" class="creative-notice">第一篇文字，正在等你开始。</p>
          <RouterLink
            class="creative-drafts-link"
            :to="{ name: 'ArticleManager', query: { status: 'draft' } }"
            >翻翻草稿箱<AppIcon name="arrow" :size="14"
          /></RouterLink>
        </section>
      </section>
      <aside class="creative-sidebar" aria-label="灵感与旧文">
        <section class="creative-capture">
          <span class="creative-eyebrow">A LITTLE THOUGHT</span>
          <h2>灵感漂流瓶</h2>
          <p>不用一开始就写完整，先留下一句。</p>
          <form @submit.prevent="captureIdea">
            <label
              >这一刻的念头<input
                ref="captureTitle"
                v-model="capture.title"
                name="idea_title"
                required
                maxlength="160"
                placeholder="今天卡在哪里，又怎么跑通了？" /></label
            ><label
              >给未来的自己留点线索<textarea
                v-model="capture.note"
                maxlength="4000"
                rows="4"
                placeholder="环境、步骤、报错，或一个还没想明白的问题…"
              /></label
            ><button class="btn btn--primary" :disabled="captureBusy || !!cardError || loading">
              {{ captureBusy ? '正在收好…' : '收进问题栏' }}<AppIcon name="arrow" :size="15" />
            </button>
          </form>
        </section>
        <section class="creative-note">
          <span class="creative-eyebrow">给下一篇，一个开头</span>
          <p>{{ prompts[promptIndex] }}</p>
          <div>
            <button @click="promptIndex = (promptIndex + 1) % prompts.length">换一张题签</button
            ><button @click="usePrompt">以它为起点<AppIcon name="arrow" :size="14" /></button>
          </div>
        </section>
      </aside>
    </div>
    <section class="creative-lab" aria-labelledby="creative-lab-title">
      <div class="creative-lab-copy">
        <span class="creative-eyebrow">BUILD SOMETHING YOU CAN PLAY WITH</span>
        <h2 id="creative-lab-title">让经验，多一张可以玩的体验卡。</h2>
        <p>从一张标签开始：换个方向、改一句话，看看排版怎样变化。</p>
        <label
          >标签上的一句话<input
            v-model="labelText"
            maxlength="30"
            placeholder="写下一份看得见的经验"
        /></label>
        <div class="creative-lab-actions">
          <button
            class="btn btn--sm"
            :aria-pressed="labelPortrait"
            @click="labelPortrait = !labelPortrait"
          >
            <AppIcon name="grid" :size="15" />{{
              labelPortrait ? '换成横版标签' : '换成竖版标签'
            }}</button
          ><RouterLink
            v-if="printArticle"
            :to="{ name: 'ArticleEdit', params: { id: printArticle.id } }"
            >继续完善打印实战<AppIcon name="arrow" :size="15"
          /></RouterLink>
        </div>
      </div>
      <div
        class="creative-label-preview"
        :class="{ 'is-portrait': labelPortrait }"
        aria-label="标签排版预览"
      >
        <span>DEVLOG / EXPERIMENT</span><strong>{{ labelText || '一份看得见的经验' }}</strong>
        <p>让教程里的代码，更接近真实。</p>
        <div class="creative-barcode" aria-hidden="true"></div>
        <small>排版演示，不连接真实打印设备</small>
      </div>
    </section>
    <a-modal
      :open="editorOpen"
      wrap-class-name="creative-card-dialog"
      title="整理这张创作卡"
      ok-text="收好这张卡片"
      cancel-text="暂不修改"
      :confirm-loading="modalBusy"
      :closable="!modalBusy"
      :mask-closable="!modalBusy"
      :keyboard="!modalBusy"
      @ok="saveCard"
      @cancel="editorOpen = false"
    >
      <form class="creative-card-form" @submit.prevent="saveCard">
        <label
          >卡片标题<input
            v-model="edit.title"
            required
            maxlength="160"
            :disabled="modalBusy" /></label
        ><label
          >实验、线索与下一步<textarea
            v-model="edit.note"
            maxlength="4000"
            rows="6"
            :disabled="modalBusy"
          /></label
        ><label
          >当前这一站<select v-model="edit.stage" :disabled="modalBusy">
            <option v-for="stage in CREATIVE_STAGES" :key="stage.value" :value="stage.value">
              {{ stage.name }}
            </option>
          </select></label
        ><label
          >关联文章（最近 50 篇）<select v-model="edit.article_id" :disabled="modalBusy">
            <option value="">暂不关联</option>
            <option v-for="article in articleOptions" :key="article.id" :value="String(article.id)">
              {{ article.title }}
            </option>
          </select></label
        ><label v-if="edit.stage === 'revisit'"
          >回访时间（北京时间，可留空）<input
            v-model="edit.review_at"
            type="datetime-local"
            :disabled="modalBusy"
        /></label>
        <p class="creative-notice">可以留下一个问题，也可以关联旧文章，给它安排一次重新验证。</p>
      </form>
    </a-modal>
  </div>
</template>
