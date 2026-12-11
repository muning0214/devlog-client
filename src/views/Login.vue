<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { fetchGithubAuthorizeUrl, fetchGithubEnabled } from '@/api/auth'
import { useUserStore } from '@/store/user'
import { useSiteSettings } from '@/composables/useSiteSettings'
import { useDocumentTitle } from '@/composables/useDocumentTitle'
import { usePortalPreferences } from '@/composables/usePortalPreferences'
import { useTheme } from '@/composables/useTheme'
import { rememberOAuthIntent } from '@/utils/oauthPending'
import { appUrl } from '@/utils/paths'
import AppIcon from '@/components/AppIcon.vue'
import PortalPetals from '@/components/PortalPetals.vue'

const route = useRoute()
const router = useRouter()
const store = useUserStore()
const { site } = useSiteSettings()
const { petals } = usePortalPreferences()
const { isDark, toggleTheme } = useTheme()

const tab = ref('login')
const tabs = ref(null)
const form = ref({ email: '', password: '', confirm: '', nickname: '' })
const busy = ref(false)
const error = ref('')
const githubEnabled = ref(false)
const githubBusy = ref(false)
const locked = computed(() => busy.value || githubBusy.value)
const title = computed(() => `${tab.value === 'login' ? '登录' : '加入'} ${site.value.site_name}`)
useDocumentTitle(
  computed(() => `${tab.value === 'login' ? '登录' : '注册'} · ${site.value.site_name}`),
)

const authTheme = computed(() => ({
  token: {
    colorPrimary: '#f27560',
    colorInfo: '#f27560',
    colorLink: isDark.value ? '#ffad97' : '#dc634d',
    colorBgContainer: isDark.value ? '#242d39' : '#fff',
    colorBorder: isDark.value ? '#455060' : '#e6e6ed',
  },
}))

const redirectTo = computed(() => {
  const requested = String(route.query.redirect || '')
  if (
    requested.startsWith('/') &&
    !requested.startsWith('//') &&
    !/[\\\u0000-\u001f]/.test(requested)
  )
    return requested
  return ['ADMIN', 'AUTHOR'].includes(store.state.user?.role)
    ? '/admin/dashboard'
    : '/admin/account'
})

onMounted(async () => {
  githubEnabled.value = Boolean(await fetchGithubEnabled())
  if (store.state.unavailable) error.value = '暂时无法连接服务，请稍后重试。'
})

const startGithub = async () => {
  if (locked.value) return
  githubBusy.value = true
  error.value = ''
  try {
    const { authorize_url: authorizeUrl, state } = await fetchGithubAuthorizeUrl()
    rememberOAuthIntent(state, 'login', redirectTo.value)
    window.location.href = authorizeUrl
  } catch (e) {
    error.value = e?.message || '无法发起 GitHub 登录'
    githubBusy.value = false
  }
}

const switchTab = (next) => {
  if (locked.value) return
  tab.value = next
  form.value.password = ''
  form.value.confirm = ''
  error.value = ''
}
const keyboardTab = async (event) => {
  if (locked.value) return
  const next =
    event.key === 'Home'
      ? 'login'
      : event.key === 'End'
        ? 'register'
        : tab.value === 'login'
          ? 'register'
          : 'login'
  switchTab(next)
  await nextTick()
  tabs.value?.querySelector('[aria-selected="true"]')?.focus()
}

const submit = async () => {
  if (locked.value) return
  error.value = ''
  busy.value = true
  try {
    if (tab.value === 'login') {
      const data = await store.login({
        email: form.value.email.trim(),
        password: form.value.password,
      })
      message.success(`欢迎回来，${data.user?.nickname || '作者'}`)
    } else {
      if (form.value.password !== form.value.confirm) {
        error.value = '两次输入的密码不一致'
        return
      }
      await store.register({
        email: form.value.email.trim(),
        password: form.value.password,
        nickname: form.value.nickname.trim() || undefined,
      })
      message.success('注册成功，已自动登录')
    }
    await router.push(redirectTo.value)
  } catch (e) {
    error.value = e?.message || '操作失败'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <a-config-provider :theme="authTheme">
    <div class="auth-page">
      <div class="auth-wallpaper" aria-hidden="true">
        <img :src="appUrl('images/portal-dusk.webp')" alt="" fetchpriority="high" />
      </div>
      <PortalPetals :enabled="petals" class="auth-petals" />
      <header class="auth-topbar">
        <RouterLink :to="{ name: 'Home' }" class="auth-brand" aria-label="返回博客首页">
          <span class="auth-brand__symbol" aria-hidden="true">📖</span>
          <span>{{ site.site_name }}<small>记录热爱，也记录生活</small></span>
        </RouterLink>
        <nav class="auth-topbar__links" aria-label="登录页导航">
          <RouterLink :to="{ name: 'Portal' }"
            ><AppIcon name="home" :size="16" /><span>起始页</span></RouterLink
          >
          <button :aria-label="isDark ? '切换浅色' : '切换深色'" @click="toggleTheme">
            <AppIcon :name="isDark ? 'sun' : 'moon'" :size="20" />
          </button>
        </nav>
      </header>

      <main class="auth-content">
        <section class="auth-card" aria-labelledby="auth-heading">
          <header class="auth-card__header">
            <span class="auth-card__greeting">{{
              tab === 'login' ? '很高兴，再次遇见你' : '欢迎来到我们的文字小天地'
            }}</span>
            <h1 id="auth-heading">{{ title }}</h1>
            <p>
              {{
                tab === 'login'
                  ? '让每一次相遇，都留下值得珍藏的回响。'
                  : '用一个账号，收藏你的想法，参与每一次交流。'
              }}
            </p>
          </header>

          <div
            ref="tabs"
            class="auth-tabs"
            role="tablist"
            aria-label="选择登录或注册"
            @keydown.right.prevent="keyboardTab"
            @keydown.left.prevent="keyboardTab"
            @keydown.home.prevent="keyboardTab"
            @keydown.end.prevent="keyboardTab"
          >
            <button
              id="auth-tab-login"
              class="auth-tab"
              :class="{ 'is-active': tab === 'login' }"
              type="button"
              role="tab"
              :aria-selected="tab === 'login'"
              aria-controls="auth-form"
              :tabindex="tab === 'login' ? 0 : -1"
              :disabled="locked"
              @click="switchTab('login')"
            >
              密码登录
            </button>
            <button
              id="auth-tab-register"
              class="auth-tab"
              :class="{ 'is-active': tab === 'register' }"
              type="button"
              role="tab"
              :aria-selected="tab === 'register'"
              aria-controls="auth-form"
              :tabindex="tab === 'register' ? 0 : -1"
              :disabled="locked"
              @click="switchTab('register')"
            >
              注册账号
            </button>
          </div>

          <p v-if="error" class="auth-message" role="alert">{{ error }}</p>
          <div id="auth-form" role="tabpanel" :aria-labelledby="'auth-tab-' + tab">
            <a-form :key="tab" class="auth-form" layout="vertical" :model="form" @finish="submit">
              <a-form-item
                label="邮箱"
                name="email"
                :rules="[
                  { required: true, message: '请输入邮箱' },
                  { type: 'email', message: '邮箱格式不正确' },
                ]"
              >
                <a-input
                  v-model:value="form.email"
                  type="email"
                  placeholder="你的邮箱地址"
                  autocomplete="username"
                  :disabled="locked"
                  size="large"
                />
              </a-form-item>
              <a-form-item
                v-if="tab === 'register'"
                label="昵称"
                name="nickname"
                extra="留空则使用邮箱 @ 前面的名字"
              >
                <a-input
                  v-model:value="form.nickname"
                  placeholder="希望大家怎么称呼你"
                  :maxlength="60"
                  :disabled="locked"
                  autocomplete="nickname"
                  size="large"
                />
              </a-form-item>
              <a-form-item
                label="密码"
                name="password"
                :rules="[
                  { required: true, message: '请输入密码' },
                  { min: 8, message: '密码至少 8 位' },
                  { max: 72, message: '密码不能超过 72 位' },
                ]"
                :extra="tab === 'register' ? '请设置 8 到 72 位密码' : undefined"
              >
                <a-input-password
                  v-model:value="form.password"
                  placeholder="请输入密码"
                  :autocomplete="tab === 'login' ? 'current-password' : 'new-password'"
                  :disabled="locked"
                  :maxlength="72"
                  size="large"
                />
              </a-form-item>
              <a-form-item
                v-if="tab === 'register'"
                label="确认密码"
                name="confirm"
                :rules="[{ required: true, message: '请再输一次密码' }]"
              >
                <a-input-password
                  v-model:value="form.confirm"
                  placeholder="再输入一次密码"
                  autocomplete="new-password"
                  :disabled="locked"
                  :maxlength="72"
                  size="large"
                />
              </a-form-item>
              <a-button
                class="auth-submit"
                type="primary"
                html-type="submit"
                size="large"
                block
                :loading="busy"
                :disabled="githubBusy"
                >{{ tab === 'login' ? '登录' : '注册并登录' }}<AppIcon name="arrow" :size="18"
              /></a-button>
            </a-form>
          </div>

          <template v-if="githubEnabled">
            <div class="auth-divider"><span>其他登录方式</span></div>
            <button class="auth-github" type="button" :disabled="locked" @click="startGithub">
              <svg
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  d="M12 .5C5.37.5 0 5.78 0 12.29c0 5.21 3.44 9.63 8.21 11.19.6.11.82-.25.82-.56v-2.17c-3.34.71-4.04-1.58-4.04-1.58-.55-1.36-1.34-1.72-1.34-1.72-1.09-.73.08-.72.08-.72 1.2.08 1.84 1.22 1.84 1.22 1.07 1.8 2.81 1.28 3.5.98.11-.77.42-1.28.76-1.58-2.67-.3-5.47-1.31-5.47-5.84 0-1.29.47-2.34 1.23-3.17-.12-.3-.53-1.5.12-3.12 0 0 1.01-.32 3.3 1.21a11.6 11.6 0 0 1 6.01 0c2.29-1.53 3.3-1.21 3.3-1.21.65 1.62.24 2.82.12 3.12.77.83 1.23 1.88 1.23 3.17 0 4.54-2.81 5.53-5.49 5.82.43.37.81 1.1.81 2.22v3.29c0 .31.21.68.83.56A12.02 12.02 0 0 0 24 12.29C24 5.78 18.63.5 12 .5z"
                /></svg
              >{{ githubBusy ? '正在跳转…' : '使用 GitHub 登录' }}
            </button>
          </template>
          <footer class="auth-card__footer">
            <span>先读一篇喜欢的文章</span>
            <RouterLink :to="{ name: 'Home' }"
              >返回博客<AppIcon name="arrow" :size="16"
            /></RouterLink>
          </footer>
        </section>
        <p class="auth-visitor-note">阅读无需登录，慢慢逛，也欢迎常来。</p>
      </main>
    </div>
  </a-config-provider>
</template>

<style scoped>
.auth-page {
  --auth-text: #38404c;
  --auth-muted: #858895;
  --auth-line: #e9e8ed;
  --auth-panel: #ffffffed;
  --auth-input: #fff;
  --auth-soft: #fff1ec;
  --auth-accent: #dc634d;
  min-height: 100svh;
  display: flex;
  flex-direction: column;
  position: relative;
  isolation: isolate;
  color: var(--auth-text);
  background: #4a3449;
}
.auth-wallpaper {
  position: fixed;
  inset: 0;
  z-index: -2;
  overflow: hidden;
}
.auth-wallpaper img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 52%;
}
.auth-wallpaper::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(125deg, #3621375c, #29132d4f 55%, #3c263573);
}
.auth-petals {
  position: fixed;
  z-index: -1;
}
.auth-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  width: 100%;
  padding: 24px 42px;
  color: white;
}
.auth-brand {
  display: inline-flex;
  gap: 10px;
  align-items: center;
  font-size: 22px;
  font-weight: 750;
  color: inherit;
  line-height: 1.15;
}
.auth-brand__symbol {
  font-size: 30px;
  filter: drop-shadow(0 2px 5px #2a0c2655);
}
.auth-brand small {
  display: block;
  font-size: 9px;
  letter-spacing: 1px;
  margin-top: 7px;
  font-weight: 400;
}
.auth-topbar__links {
  display: flex;
  align-items: center;
  gap: 20px;
}
.auth-topbar__links a,
.auth-topbar__links button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  color: inherit;
  border: 0;
  background: transparent;
  padding: 8px 0;
  font-size: 14px;
}
.auth-topbar__links a:hover,
.auth-topbar__links button:hover {
  color: #ffd1c0;
}
.auth-content {
  flex: 1;
  width: 100%;
  padding: 24px 24px 34px;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 22px;
}
.auth-card {
  width: min(460px, calc(100vw - 48px));
  padding: 36px 38px 24px;
  border: 1px solid #ffffffb8;
  border-radius: 24px;
  background: var(--auth-panel);
  box-shadow:
    0 22px 80px #200b2e30,
    0 3px 15px #200b2e12;
  backdrop-filter: blur(18px);
}
.auth-card__header {
  text-align: center;
}
.auth-card__greeting {
  display: inline-block;
  color: var(--auth-accent);
  font-size: 12px;
  letter-spacing: 1px;
  padding: 5px 12px;
  border-radius: 30px;
  background: var(--auth-soft);
}
.auth-card__header h1 {
  margin: 17px 0 9px;
  font-size: 28px;
  letter-spacing: 0;
  font-weight: 750;
  color: var(--auth-text);
  line-height: 1.5;
}
.auth-card__header p {
  font-size: 12px;
  color: var(--auth-muted);
  line-height: 1.9;
  margin: 0 0 24px;
}
.auth-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  padding: 4px;
  border-radius: 12px;
  background: var(--auth-soft);
  gap: 4px;
  margin-bottom: 25px;
}
.auth-tab {
  border: 0;
  border-radius: 9px;
  padding: 11px 5px;
  background: transparent;
  color: var(--auth-muted);
  font-size: 14px;
  font-weight: 600;
}
.auth-tab.is-active {
  color: var(--auth-accent);
  background: var(--auth-panel);
  box-shadow: 0 2px 8px #9a493217;
}
.auth-message {
  color: #bf3441;
  border: 1px solid #f4c2c7;
  background: #fff0f2;
  padding: 11px 13px;
  font-size: 13px;
  line-height: 1.7;
  border-radius: 9px;
  margin: 0 0 18px;
}
.auth-form :deep(.ant-form-item) {
  margin-bottom: 21px;
}
.auth-form :deep(.ant-form-item-label) {
  padding-bottom: 8px;
}
.auth-form :deep(.ant-form-item-label > label) {
  font-size: 13px;
  color: var(--auth-text);
}
.auth-form :deep(.ant-input-affix-wrapper),
.auth-form :deep(input.ant-input) {
  border-radius: 10px;
  font-size: 14px;
  background: var(--auth-input);
  color: var(--auth-text);
  border-color: var(--auth-line);
}
.auth-form :deep(.ant-input-affix-wrapper) {
  padding: 10px 13px;
}
.auth-form :deep(input.ant-input:not(.ant-input-affix-wrapper input)) {
  padding: 10px 13px;
}
.auth-form :deep(.ant-form-item-extra) {
  color: var(--auth-muted);
  font-size: 11px;
  padding-top: 6px;
}
.auth-form :deep(.ant-input::placeholder) {
  color: #a6a7b1;
}
.auth-form :deep(.auth-submit) {
  height: 46px;
  border: 0;
  margin-top: 3px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  background: linear-gradient(110deg, #f47c5e, #ef7696);
  box-shadow: 0 5px 16px #f27d6230;
  border-radius: 11px;
  font-size: 15px;
  font-weight: 600;
  color: white;
}
.auth-form :deep(.auth-submit:hover:not(:disabled)) {
  background: linear-gradient(110deg, #ef6d4f, #ed6389);
  color: white;
}
.auth-divider {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 22px 0 14px;
  color: var(--auth-muted);
  font-size: 11px;
}
.auth-divider::before,
.auth-divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--auth-line);
}
.auth-github {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  width: 100%;
  height: 43px;
  border: 1px solid var(--auth-line);
  border-radius: 10px;
  background: transparent;
  color: var(--auth-text);
  font-size: 13px;
}
.auth-github:hover:not(:disabled) {
  border-color: var(--auth-accent);
  color: var(--auth-accent);
}
.auth-card__footer {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  margin-top: 25px;
  padding-top: 18px;
  border-top: 1px solid var(--auth-line);
  font-size: 12px;
  color: var(--auth-muted);
}
.auth-card__footer a {
  display: inline-flex;
  gap: 5px;
  align-items: center;
  color: var(--auth-accent);
  white-space: nowrap;
}
.auth-visitor-note {
  color: #fffffff0;
  font-size: 12px;
  text-shadow: 0 1px 8px #2b103a99;
  text-align: center;
  margin: 0;
}
.auth-page :is(button, a):focus-visible {
  outline-color: #ffb79e;
}
:global(html[data-theme='dark'] .auth-page) {
  --auth-text: #edf0f6;
  --auth-muted: #adb4c1;
  --auth-line: #44505f;
  --auth-panel: #1e2733ed;
  --auth-input: #242d39;
  --auth-soft: #483039;
  --auth-accent: #ffb19c;
}
:global(html[data-theme='dark'] .auth-card) {
  border-color: #76809542;
}
:global(html[data-theme='dark'] .auth-wallpaper::after) {
  background: #1713268a;
}
:global(html[data-theme='dark'] .auth-message) {
  color: #ffbdc7;
  background: #4f2733;
  border-color: #79414e;
}
@media (max-width: 640px) {
  .auth-topbar {
    padding: 20px 20px 8px;
    gap: 12px;
  }
  .auth-brand {
    font-size: 18px;
  }
  .auth-brand__symbol {
    font-size: 26px;
  }
  .auth-brand small {
    font-size: 8px;
    letter-spacing: 0;
  }
  .auth-topbar__links {
    gap: 15px;
  }
  .auth-topbar__links a {
    font-size: 12px;
  }
  .auth-content {
    padding: 30px 18px;
    gap: 18px;
  }
  .auth-card {
    width: min(440px, calc(100vw - 36px));
    padding: 30px 25px 23px;
    border-radius: 20px;
  }
  .auth-card__header h1 {
    font-size: 26px;
  }
  .auth-wallpaper img {
    object-position: 40% center;
  }
  .auth-card__footer {
    font-size: 11px;
  }
}
@media (max-height: 680px) {
  .auth-topbar {
    padding-top: 17px;
    padding-bottom: 8px;
  }
  .auth-content {
    place-content: start center;
    padding-top: 20px;
  }
}
@media (max-width: 360px) {
  .auth-card {
    padding-right: 20px;
    padding-left: 20px;
  }
  .auth-card__header p {
    font-size: 11px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .auth-page *,
  .auth-page *::before,
  .auth-page *::after {
    animation: none !important;
    transition: none !important;
  }
}
</style>
