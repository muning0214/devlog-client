/** Card timestamps are Shanghai local time, without an implicit UTC conversion. */
export const CREATIVE_STAGES = [
  {
    value: 'question',
    name: '问题',
    icon: 'chat',
    hint: '先记下，卡在哪里。',
    next: 'experiment',
    nextLabel: '带去实验',
    empty: '把一次报错或一个念头，收进第一张卡片。',
  },
  {
    value: 'experiment',
    name: '实验',
    icon: 'code',
    hint: '留下，跑通的证据。',
    next: 'writing',
    nextLabel: '整理成文',
    empty: '留下环境、步骤和验证结果，给文章一个可信的起点。',
  },
  {
    value: 'writing',
    name: '成文',
    icon: 'edit',
    hint: '把过程，讲给别人。',
    next: 'revisit',
    nextLabel: '留待回访',
    empty: '把验证过的经验，整理成别人也能走通的一条路。',
  },
  {
    value: 'revisit',
    name: '回访',
    icon: 'clock',
    hint: '再确认，方案还有效。',
    next: 'experiment',
    nextLabel: '重新验证',
    empty: '给旧方案留一个回访日期，慢慢补上新的发现。',
  },
]
export function defaultReviewAt(days = 14) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(Date.now() + days * 86400000))
  const value = (type) => parts.find((part) => part.type === type)?.value
  return `${value('year')}-${value('month')}-${value('day')} 20:00:00`
}
export const toReviewInput = (value) => (value ? String(value).replace(' ', 'T').slice(0, 16) : '')
export const fromReviewInput = (value) =>
  value ? `${String(value).replace('T', ' ').slice(0, 16)}:00` : null
export function reviewIsDue(value, now = Date.now()) {
  if (!value) return false
  const epoch = Date.parse(`${String(value).replace(' ', 'T')}+08:00`)
  return Number.isFinite(epoch) && epoch <= now
}
export function creativePayload(card, overrides = {}) {
  return {
    title: card.title,
    note: card.note || '',
    stage: card.stage,
    article_id: card.article_title ? card.article_id : null,
    review_at: card.review_at || null,
    ...overrides,
  }
}
