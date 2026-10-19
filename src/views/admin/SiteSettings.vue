<script setup>
import { onMounted, reactive, ref } from 'vue'
import { message } from 'ant-design-vue'
import { fetchSettings, saveSettings } from '@/api/settings'
import { uploadFile } from '@/api/file'
import { assetUrl } from '@/api/request'
import { useSiteSettings } from '@/composables/useSiteSettings'
import PageState from '@/components/PageState.vue'
const { reload } = useSiteSettings(),
  form = reactive({}),
  loading = ref(true),
  busy = ref(false),
  uploading = ref(''),
  error = ref('')
const fields = [
  ['site_name', '站点名称', 60],
  ['tagline', '站点简介', 120],
  ['author_name', '作者名称', 60],
  ['author_bio', '作者介绍', 300],
  ['email', '联系邮箱', 120],
  ['github', 'GitHub 地址', 255],
  ['hero_title', '首屏标题', 120],
  ['hero_subtitle', '首屏副标题', 300],
  ['announcement', '小站公告', 500],
  ['footer_text', '页脚文字', 300],
  ['icp', '备案号', 80],
]
async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await fetchSettings()
    for (const [key] of fields) form[key] = data?.[key] || ''
    form.about_md = data?.about_md || ''
    form.avatar_path = data?.avatar_path || ''
    form.hero_image = data?.hero_image || ''
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}
onMounted(load)
async function save() {
  busy.value = true
  try {
    await saveSettings({ ...form })
    await reload()
    message.success('站点设置已更新')
  } catch (e) {
    message.error(e.message)
  } finally {
    busy.value = false
  }
}
async function upload(event, key) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  uploading.value = key
  try {
    form[key] = (await uploadFile(file, key === 'avatar_path' ? 'avatars' : 'covers')).path
    message.success('上传完成，保存设置后生效')
  } catch (e) {
    message.error(e.message)
  } finally {
    uploading.value = ''
  }
}
</script>
<template>
  <div class="studio-content">
    <div class="studio-title">
      <div>
        <span class="eyebrow">MAKE IT YOURS</span>
        <h1>站点设置</h1>
        <p>为你的小站，添上独一无二的个性。</p>
      </div>
    </div>
    <section class="paper studio-panel">
      <PageState :loading="loading" :error="error"
        ><template #action><button class="btn" @click="load">重新加载</button></template>
        <form class="settings-form" @submit.prevent="save">
          <h2>基本信息与首页</h2>
          <div class="form-columns">
            <label v-for="[key, label, max] in fields" :key="key"
              >{{ label
              }}<input
                v-model="form[key]"
                :maxlength="max"
                :type="key === 'email' ? 'email' : key === 'github' ? 'url' : 'text'"
                :required="['site_name', 'author_name'].includes(key)"
            /></label>
          </div>
          <h2>站点图片</h2>
          <div class="form-columns">
            <label
              v-for="[key, label] in [
                ['avatar_path', '作者头像'],
                ['hero_image', '首页背景'],
              ]"
              :key="key"
              >{{ label }}
              <div class="upload-setting">
                <img
                  v-if="form[key]"
                  class="settings-image"
                  :src="assetUrl(form[key])"
                  :alt="label"
                /><input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  :disabled="!!uploading"
                  @change="upload($event, key)"
                /><button
                  v-if="form[key]"
                  type="button"
                  class="text-button"
                  @click="form[key] = ''"
                >
                  使用默认图片
                </button>
              </div>
              <small class="form-hint">{{
                uploading === key ? '正在上传…' : '最大 6MB，保存后生效。'
              }}</small></label
            >
          </div>
          <h2>关于页</h2>
          <label>关于作者（Markdown）<textarea v-model="form.about_md" rows="12" /></label>
          <footer>
            <button class="btn btn--primary" :disabled="busy || !!uploading">
              {{ busy ? '保存中…' : '保存站点设置' }}</button
            ><span class="form-hint">设置会同步到首页、侧栏和关于页。</span>
          </footer>
        </form></PageState
      >
    </section>
  </div>
</template>
