<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { deleteManaged, fetchManaged, saveManaged } from '@/api/community'
import { uploadFile } from '@/api/file'
import { formatDateTime } from '@/utils/format'
import PageState from '@/components/PageState.vue'
import AppIcon from '@/components/AppIcon.vue'
const route = useRoute(),
  kind = computed(() => route.params.section)
const definitions = {
  categories: {
    title: '文章分类',
    description: '为记录整理脉络，让每一篇文章都有归处。',
    label: '分类',
    fields: [
      ['name', '分类名称', 'text', true, 60],
      ['slug', '链接标识（小写英文与连字符）', 'text', true, 80],
      ['description', '分类介绍', 'textarea', false, 300],
      ['sort', '排序（数字越小越靠前）', 'number'],
    ],
  },
  tags: {
    title: '标签管理',
    description: '用关键词串起灵感，让内容更容易被发现。',
    label: '标签',
    fields: [
      ['name', '标签名称', 'text', true, 60],
      ['slug', '标签标识', 'text', false, 60],
      ['description', '标签介绍', 'textarea', false, 300],
      ['color', '标签颜色', 'color'],
    ],
  },
  links: {
    title: '友链花园',
    description: '把值得常去的小站，安放在花园里。',
    label: '友链',
    fields: [
      ['name', '网站名称', 'text', true, 80],
      ['url', '网站地址', 'url', true, 500],
      ['avatar', '头像地址（HTTP/HTTPS）', 'url', false, 500],
      ['description', '一句话介绍', 'textarea', false, 300],
      ['sort', '排序', 'number'],
      ['visible', '公开展示', 'checkbox'],
    ],
  },
  moments: {
    title: '生活动态',
    description: '记下即时的心情，留住日常的微光。',
    label: '动态',
    fields: [
      ['content', '动态内容', 'textarea', true, 5000],
      ['location', '地点 / 心情标签', 'text', false, 120],
      ['published', '公开展示', 'checkbox'],
    ],
  },
  comments: {
    title: '评论审核',
    description: '欢迎善意的回响，让交流在这里慢慢发生。',
    label: '评论',
    fields: [],
  },
}
const config = computed(() => definitions[kind.value]),
  rows = ref([]),
  loading = ref(true),
  error = ref(''),
  page = ref(1),
  pages = ref(1),
  total = ref(0),
  status = ref('pending'),
  open = ref(false),
  id = ref(null),
  busy = ref(false),
  uploading = ref(false),
  form = reactive({})
let generation = 0
async function load() {
  const current = ++generation
  loading.value = true
  error.value = ''
  try {
    const r = await fetchManaged(kind.value, {
      page: page.value,
      size: 20,
      ...(kind.value === 'comments' ? { status: status.value } : {}),
    })
    if (current !== generation) return
    rows.value = Array.isArray(r) ? r : r.list
    total.value = r.total ?? rows.value.length
    pages.value = r.total_pages || 1
  } catch (e) {
    if (current === generation) error.value = e.message
  } finally {
    if (current === generation) loading.value = false
  }
}
watch(
  kind,
  () => {
    open.value = false
    page.value = 1
    load()
  },
  { immediate: true },
)
const turn = (p) => {
  page.value = p
  load()
}
function edit(item) {
  id.value = item?.id || null
  for (const key of Object.keys(form)) delete form[key]
  Object.assign(
    form,
    {
      name: '',
      slug: '',
      description: '',
      sort: 0,
      color: '#288c82',
      visible: true,
      published: true,
      content: '',
      image_path: '',
      location: '',
      url: '',
      avatar: '',
    },
    item || {},
  )
  open.value = true
}
async function save() {
  busy.value = true
  try {
    const payload = {}
    for (const [key] of config.value.fields) payload[key] = form[key]
    if (kind.value === 'moments') payload.image_path = form.image_path
    if (kind.value === 'tags' && !payload.slug) delete payload.slug
    await saveManaged(kind.value, id.value, payload)
    message.success('已保存')
    open.value = false
    await load()
  } catch (e) {
    message.error(e.message)
  } finally {
    busy.value = false
  }
}
async function upload(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  uploading.value = true
  try {
    form.image_path = (await uploadFile(file, 'images')).path
    message.success('配图已上传')
  } catch (e) {
    message.error(e.message)
  } finally {
    uploading.value = false
  }
}
function remove(item) {
  const resource = kind.value
  Modal.confirm({
    title: `删除这条${config.value.label}？`,
    content:
      resource === 'categories'
        ? '文章会保留，并变为未分类。'
        : resource === 'tags'
          ? '该标签会从文章中移除。'
          : '此操作无法撤销。',
    okText: '删除',
    cancelText: '取消',
    okType: 'danger',
    async onOk() {
      try {
        await deleteManaged(resource, item.id)
        message.success('已删除')
        if (rows.value.length === 1 && page.value > 1) page.value--
        await load()
      } catch (e) {
        message.error(e.message)
      }
    },
  })
}
async function moderate(item, next) {
  try {
    await saveManaged('comments', item.id, { status: next })
    message.success(next === 'approved' ? '评论已公开' : '状态已更新')
    await load()
  } catch (e) {
    message.error(e.message)
  }
}
</script>
<template>
  <div class="studio-content">
    <div class="studio-title">
      <div>
        <span class="eyebrow">CURATE YOUR WORLD</span>
        <h1>{{ config.title }}</h1>
        <p>{{ config.description }}</p>
      </div>
      <button v-if="kind !== 'comments'" class="btn btn--primary" @click="edit()">
        <AppIcon name="edit" />新增{{ config.label }}
      </button>
    </div>
    <section class="paper studio-panel">
      <div class="studio-panel-head">
        <h2>
          全部{{ config.label }} <small>{{ total }}</small>
        </h2>
        <select v-if="kind === 'comments'" v-model="status" aria-label="审核状态" @change="turn(1)">
          <option value="pending">待审核</option>
          <option value="approved">已通过</option>
          <option value="rejected">已拒绝</option>
          <option value="">全部评论</option>
        </select>
      </div>
      <PageState
        :loading="loading"
        :error="error"
        :empty="!rows.length"
        :empty-text="`暂无${config.label}`"
        ><template #action><button class="btn" @click="load">重新加载</button></template>
        <div class="table-scroll">
          <table class="studio-table">
            <thead>
              <tr>
                <th>
                  {{ kind === 'comments' ? '评论内容' : kind === 'moments' ? '动态内容' : '名称' }}
                </th>
                <th>{{ kind === 'comments' ? '作者与文章' : '说明' }}</th>
                <th>状态 / 排序</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in rows" :key="item.id">
                <td>
                  <p>{{ item.name || item.content }}</p>
                  <small v-if="item.created_at">{{ formatDateTime(item.created_at) }}</small>
                </td>
                <td>
                  <template v-if="kind === 'comments'"
                    ><strong>{{ item.author_name }}</strong
                    ><small>{{ item.article_title }}</small></template
                  ><template v-else
                    >{{ item.description || item.location || item.slug || '—'
                    }}<small v-if="item.url">{{ item.url }}</small></template
                  >
                </td>
                <td>
                  <span v-if="kind === 'comments'" class="status-pill" :class="item.status">{{
                    { pending: '待审核', approved: '已通过', rejected: '已拒绝' }[item.status]
                  }}</span
                  ><span
                    v-else-if="kind === 'moments' || kind === 'links'"
                    class="status-pill"
                    :class="(item.published ?? item.visible) ? 'published' : 'draft'"
                    >{{ (item.published ?? item.visible) ? '公开' : '隐藏' }}</span
                  ><span v-else>{{ item.sort ?? item.slug }}</span>
                </td>
                <td>
                  <div class="row-actions">
                    <template v-if="kind === 'comments'"
                      ><button
                        v-if="item.status !== 'approved'"
                        class="text-button"
                        @click="moderate(item, 'approved')"
                      >
                        通过</button
                      ><button
                        v-if="item.status !== 'rejected'"
                        class="text-button"
                        @click="moderate(item, 'rejected')"
                      >
                        拒绝
                      </button></template
                    ><button v-else class="text-button" @click="edit(item)">编辑</button
                    ><button class="text-button danger" @click="remove(item)">删除</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div></PageState
      >
      <div v-if="pages > 1" class="pager">
        <button :disabled="page <= 1" @click="turn(page - 1)">上一页</button
        ><span>{{ page }}/{{ pages }}</span
        ><button :disabled="page >= pages" @click="turn(page + 1)">下一页</button>
      </div>
    </section>
    <a-modal
      v-model:open="open"
      :title="`${id ? '编辑' : '新增'}${config.label}`"
      :footer="null"
      :mask-closable="false"
      ><form class="manage-form" @submit.prevent="save">
        <label
          v-for="[key, label, type, required, max] in config.fields"
          :key="key"
          :class="{ checkbox: type === 'checkbox' }"
          ><span>{{ label }}{{ required ? ' *' : '' }}</span
          ><textarea
            v-if="type === 'textarea'"
            v-model="form[key]"
            :required="required"
            :maxlength="max" /><input
            v-else-if="type === 'checkbox'"
            v-model="form[key]"
            type="checkbox" /><input
            v-else-if="type === 'number'"
            v-model.number="form[key]"
            type="number"
            min="0"
            max="9999" /><input
            v-else
            v-model="form[key]"
            :type="type"
            :required="required"
            :maxlength="max"
            :disabled="kind === 'tags' && key === 'slug' && !!id" /></label
        ><label v-if="kind === 'moments'"
          >动态配图<input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            :disabled="uploading"
            @change="upload"
          /><small>{{
            uploading ? '正在上传…' : form.image_path ? '已添加配图' : '可选，最大 6MB'
          }}</small
          ><button
            v-if="form.image_path"
            type="button"
            class="text-button"
            @click="form.image_path = ''"
          >
            移除配图
          </button></label
        ><button class="btn btn--primary" :disabled="busy || uploading">
          {{ busy ? '保存中…' : '保存' }}
        </button>
      </form></a-modal
    >
  </div>
</template>
