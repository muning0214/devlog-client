<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { fetchComments, postComment } from '@/api/community'
import { useUserStore } from '@/store/user'
import { formatDateTime } from '@/utils/format'
import { message } from 'ant-design-vue'
import AppIcon from './AppIcon.vue'
const props = defineProps({
  slug: { type: String, required: true },
  enabled: { type: Boolean, default: true },
})
const emit = defineEmits(['loaded'])
const store = useUserStore(),
  route = useRoute(),
  rows = ref([]),
  total = ref(0),
  page = ref(1),
  pages = ref(1),
  loading = ref(false),
  error = ref(''),
  content = ref(''),
  reply = ref(null),
  busy = ref(false)
let generation = 0
const signedIn = computed(() => !!store.state.user)
async function load() {
  const current = ++generation
  loading.value = true
  error.value = ''
  try {
    const r = await fetchComments(props.slug, page.value)
    if (current !== generation) return
    rows.value = r.list
    total.value = r.total
    emit('loaded', total.value)
    pages.value = r.total_pages || 1
  } catch (e) {
    if (current === generation) error.value = e.message
  } finally {
    if (current === generation) loading.value = false
  }
}
watch(
  () => props.slug,
  () => {
    page.value = 1
    content.value = ''
    reply.value = null
    load()
  },
  { immediate: true },
)
async function submit() {
  if (content.value.trim().length < 2) {
    message.warning('请至少输入两个字')
    return
  }
  busy.value = true
  try {
    const r = await postComment(props.slug, {
      content: content.value.trim(),
      parent_id: reply.value?.id,
    })
    message.success(r.status === 'approved' ? '评论已发布' : '评论已提交，审核通过后会显示')
    content.value = ''
    reply.value = null
    page.value = 1
    await load()
  } catch (e) {
    message.error(e.message)
  } finally {
    busy.value = false
  }
}
const turn = (p) => {
  page.value = p
  load()
}
</script>
<template>
  <section class="comment-section">
    <h2>
      <AppIcon name="chat" /> 留下一点回响 <small>{{ total }} 条评论</small>
    </h2>
    <form v-if="enabled && signedIn" @submit.prevent="submit" class="comment-form">
      <div v-if="reply" class="reply-hint">
        回复 {{ reply.author_name }} <button type="button" @click="reply = null">取消</button>
      </div>
      <textarea
        v-model="content"
        aria-label="评论内容"
        placeholder="分享你的想法，善意的交流让文字更有温度。"
        minlength="2"
        maxlength="2000"
        required
      />
      <div>
        <small>评论审核通过后公开 · {{ content.length }}/2000</small
        ><button class="btn btn--primary" :disabled="busy">
          {{ busy ? '发送中…' : '发表评论' }}
        </button>
      </div>
    </form>
    <p v-else-if="enabled" class="comment-login">
      <RouterLink :to="{ name: 'Login', query: { redirect: route.fullPath } }">登录</RouterLink>
      后，和我们聊聊你的想法。
    </p>
    <p v-else class="muted">这篇文章暂不开放新评论。</p>
    <p v-if="loading" class="muted">正在读取评论…</p>
    <p v-if="error" role="alert">
      {{ error }} <button class="text-button" @click="load">重试</button>
    </p>
    <p v-if="!loading && !error && !rows.length" class="comment-empty">
      还没有评论，来做第一个留下回响的人。
    </p>
    <article v-for="c in rows" :key="c.id" class="comment">
      <span class="comment-avatar">{{ c.author_name?.slice(0, 1) || '访' }}</span>
      <div>
        <header>
          <strong>{{ c.author_name }}</strong
          ><time>{{ formatDateTime(c.created_at) }}</time>
        </header>
        <small v-if="c.parent_id" class="muted">回复 #{{ c.parent_id }}</small>
        <p>{{ c.content }}</p>
        <button v-if="enabled && signedIn" class="text-button" @click="reply = c">回复</button>
      </div>
    </article>
    <div v-if="pages > 1" class="pager">
      <button :disabled="page <= 1" @click="turn(page - 1)">上一页</button
      ><span>{{ page }}/{{ pages }}</span
      ><button :disabled="page >= pages" @click="turn(page + 1)">下一页</button>
    </div>
  </section>
</template>
