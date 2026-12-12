<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { GithubOutlined, MailOutlined } from '@ant-design/icons-vue'
import {
  changePassword,
  fetchGithubBindUrl,
  fetchGithubEnabled,
  fetchIdentities,
  fetchMe,
  unbindGithub,
} from '@/api/auth'
import { useUserStore } from '@/store/user'
import { useSiteSettings } from '@/composables/useSiteSettings'
import { useDocumentTitle } from '@/composables/useDocumentTitle'
import { rememberOAuthIntent } from '@/utils/oauthPending'
import { formatDate } from '@/utils/format'
import AppIcon from '@/components/AppIcon.vue'

const { site } = useSiteSettings()
const store = useUserStore()
useDocumentTitle(computed(() => `我的账号 · ${site.value.site_name}`))
const user = computed(() => store.state.user)
const hasPassword = computed(() => user.value?.has_password !== false)
const canCreate = computed(() => ['ADMIN', 'AUTHOR'].includes(user.value?.role))
const roleName = computed(
  () => ({ ADMIN: '管理员', AUTHOR: '作者', READER: '读者' })[user.value?.role] || '成员',
)
const initial = computed(() =>
  (user.value?.nickname || user.value?.email || 'U').slice(0, 1).toUpperCase(),
)
const form = reactive({ oldPassword: '', newPassword: '', confirm: '' })
const busy = ref(false),
  formError = ref(''),
  passwordsVisible = ref(false)
const identities = ref([]),
  githubEnabled = ref(false),
  bindBusy = ref(false)
const githubIdentity = computed(() =>
  identities.value.find((identity) => identity.provider === 'github'),
)
const isLastMethod = computed(() => !hasPassword.value && identities.value.length <= 1)

const load = async () => {
  try {
    store.state.user = await fetchMe()
  } catch {
    /* Global authentication handling owns expired sessions. */
  }
  const [enabled, list] = await Promise.all([fetchGithubEnabled(), fetchIdentities()])
  githubEnabled.value = Boolean(enabled)
  identities.value = list || []
}
onMounted(load)
const submitPassword = async () => {
  if (busy.value) return
  formError.value = ''
  if (form.newPassword !== form.confirm) {
    formError.value = '两次输入的新密码不一致，请重新确认。'
    return
  }
  busy.value = true
  try {
    await changePassword({ oldPassword: form.oldPassword, newPassword: form.newPassword })
    message.success(
      hasPassword.value
        ? '密码已更新，下次登录请使用新密码'
        : '密码已设置，现在可以用邮箱密码登录了',
    )
    Object.assign(form, { oldPassword: '', newPassword: '', confirm: '' })
    passwordsVisible.value = false
    await load()
  } catch (error) {
    formError.value = error?.message || '暂时无法更新密码，请稍后重试。'
  } finally {
    busy.value = false
  }
}
const startBind = async () => {
  if (bindBusy.value) return
  bindBusy.value = true
  try {
    const { authorize_url: authorizeUrl, state } = await fetchGithubBindUrl()
    rememberOAuthIntent(state, 'bind')
    window.location.href = authorizeUrl
  } catch (error) {
    message.error(error?.message || '无法发起绑定')
    bindBusy.value = false
  }
}
const confirmUnbind = () => {
  Modal.confirm({
    title: '解绑 GitHub？',
    content: '解绑后就不能再用这个 GitHub 账号登录了，随时可以重新绑定。',
    okText: '解绑',
    okType: 'danger',
    cancelText: '取消',
    async onOk() {
      try {
        await unbindGithub()
        message.success('已解绑')
        await load()
      } catch (error) {
        message.error(error?.message || '解绑失败')
      }
    },
  })
}
</script>

<template>
  <div class="account-page">
    <header class="account-page__heading">
      <span class="account-page__eyebrow">YOUR PERSONAL SPACE</span>
      <h1>我的账号</h1>
      <p>管理登录方式，让每一次回来都安心。</p>
    </header>
    <div class="account-page__layout">
      <aside class="account-profile" aria-labelledby="account-profile-title">
        <div class="account-section-heading">
          <AppIcon name="user" :size="19" />
          <h2 id="account-profile-title">当前账号</h2>
        </div>
        <div class="account-profile__identity">
          <span class="account-profile__avatar" aria-hidden="true">{{ initial }}</span>
          <div>
            <h3>{{ user?.nickname || '我的账号' }}</h3>
            <p>{{ user?.email || '正在读取账号…' }}</p>
          </div>
        </div>
        <dl class="account-profile__facts">
          <div>
            <dt>账号角色</dt>
            <dd>{{ roleName }}</dd>
          </div>
          <div>
            <dt>密码状态</dt>
            <dd>
              <span class="account-status" :class="{ 'account-status--muted': !hasPassword }"
                ><span aria-hidden="true"></span>{{ hasPassword ? '已设置' : '待设置' }}</span
              >
            </dd>
          </div>
          <div>
            <dt>GitHub 绑定</dt>
            <dd>{{ githubIdentity ? '已绑定' : '未绑定' }}</dd>
          </div>
        </dl>
        <RouterLink class="account-profile__back" :to="{ name: canCreate ? 'Dashboard' : 'Home' }"
          ><AppIcon :name="canCreate ? 'pin' : 'home'" :size="16" />{{
            canCreate ? '返回创作航线' : '返回博客'
          }}<AppIcon name="arrow" :size="16"
        /></RouterLink>
      </aside>

      <div class="account-page__main">
        <section class="account-panel" aria-labelledby="account-methods-title">
          <header class="account-panel__heading">
            <div class="account-section-heading">
              <AppIcon name="link" :size="19" />
              <h2 id="account-methods-title">登录方式</h2>
            </div>
            <p>选择你习惯的方式，回到自己的创作空间。</p>
          </header>
          <ul class="account-methods">
            <li class="account-method">
              <span class="account-method__icon"><MailOutlined aria-hidden="true" /></span>
              <div class="account-method__copy">
                <h3>邮箱与密码</h3>
                <p>{{ hasPassword ? user?.email : '设置密码后，可以使用邮箱登录。' }}</p>
              </div>
              <span class="account-status" :class="{ 'account-status--muted': !hasPassword }">{{
                hasPassword ? '已启用' : '待设置'
              }}</span>
            </li>
            <li class="account-method">
              <span class="account-method__icon"><GithubOutlined aria-hidden="true" /></span>
              <div class="account-method__copy">
                <h3>GitHub</h3>
                <p v-if="githubIdentity">
                  已绑定 @{{ githubIdentity.provider_username
                  }}<span v-if="githubIdentity.created_at" class="account-method__date"
                    >{{ formatDate(githubIdentity.created_at) }} 绑定</span
                  >
                </p>
                <p v-else>
                  {{
                    githubEnabled
                      ? '绑定后，可直接使用 GitHub 登录。'
                      : '当前暂未开放 GitHub 登录。'
                  }}
                </p>
              </div>
              <div class="account-method__action">
                <button
                  v-if="!githubIdentity && githubEnabled"
                  type="button"
                  class="account-button account-button--subtle"
                  :disabled="bindBusy"
                  @click="startBind"
                >
                  {{ bindBusy ? '正在前往…' : '绑定 GitHub' }}</button
                ><a-tooltip
                  v-else-if="githubIdentity"
                  :title="isLastMethod ? '请先设置密码，再解绑当前唯一的登录方式' : ''"
                  ><button
                    type="button"
                    class="account-button account-button--subtle"
                    :disabled="isLastMethod"
                    @click="confirmUnbind"
                  >
                    解绑
                  </button></a-tooltip
                ><span v-else class="account-status account-status--muted">未开放</span>
              </div>
            </li>
          </ul>
        </section>

        <section
          class="account-panel account-panel--password"
          aria-labelledby="account-password-title"
        >
          <header class="account-panel__heading">
            <div class="account-section-heading">
              <AppIcon name="settings" :size="19" />
              <h2 id="account-password-title">{{ hasPassword ? '修改密码' : '设置密码' }}</h2>
            </div>
            <p>
              {{
                hasPassword
                  ? '使用独立的密码，妥善保管你的账号。'
                  : '为账号设置密码，也可以通过邮箱登录。'
              }}
            </p>
          </header>
          <form
            class="account-password-form"
            :aria-busy="busy"
            @submit.prevent="submitPassword"
            @input="formError = ''"
          >
            <div v-if="hasPassword" class="account-field">
              <label for="account-current-password">当前密码<span aria-hidden="true">*</span></label
              ><input
                id="account-current-password"
                v-model="form.oldPassword"
                :type="passwordsVisible ? 'text' : 'password'"
                autocomplete="current-password"
                placeholder="输入当前使用的密码"
                :disabled="busy"
                required
              />
            </div>
            <div class="account-field">
              <label for="account-new-password">新密码<span aria-hidden="true">*</span></label
              ><input
                id="account-new-password"
                v-model="form.newPassword"
                :type="passwordsVisible ? 'text' : 'password'"
                autocomplete="new-password"
                placeholder="设置一个新的密码"
                minlength="8"
                maxlength="72"
                aria-describedby="account-password-guidance"
                :disabled="busy"
                required
              /><small id="account-password-guidance"
                >使用 8–72 个字符，建议组合字母、数字与符号。</small
              >
            </div>
            <div class="account-field">
              <label for="account-confirm-password"
                >确认新密码<span aria-hidden="true">*</span></label
              ><input
                id="account-confirm-password"
                v-model="form.confirm"
                :type="passwordsVisible ? 'text' : 'password'"
                autocomplete="new-password"
                placeholder="再次输入新密码"
                minlength="8"
                maxlength="72"
                :disabled="busy"
                required
              />
            </div>
            <label class="account-password-visibility"
              ><input
                v-model="passwordsVisible"
                type="checkbox"
                :disabled="busy"
              />显示输入的密码</label
            >
            <p v-if="formError" class="account-form-error" role="alert">{{ formError }}</p>
            <footer class="account-password-form__footer">
              <button class="account-button account-button--primary" type="submit" :disabled="busy">
                {{ busy ? '正在保存…' : hasPassword ? '更新密码' : '设置密码'
                }}<AppIcon v-if="!busy" name="arrow" :size="16" /></button
              ><span>保存成功后，下次登录请使用新密码。</span>
            </footer>
          </form>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.account-page {
  --account-coral: #c9644d;
  width: 100%;
  max-width: 1440px;
  margin: 0 auto;
  padding: 30px clamp(20px, 2.8vw, 42px) 44px;
  font-family: var(--font-sans);
  color: var(--text);
  container: account-page / inline-size;
}
:global(html[data-theme='dark'] .account-page) {
  --account-coral: #ffa88d;
}
.account-page__heading {
  margin-bottom: 26px;
}
.account-page__eyebrow {
  color: var(--account-coral);
  font-size: 11px;
  letter-spacing: 1.6px;
  line-height: 1.8;
}
.account-page__heading h1 {
  margin: 7px 0 6px;
  font-size: clamp(25px, 2.4vw, 31px);
  font-weight: 650;
  line-height: 1.45;
  letter-spacing: -0.6px;
}
.account-page__heading > p {
  margin: 0;
  font-size: 13px;
  line-height: 1.9;
  color: var(--text-soft);
}
.account-page__layout {
  display: grid;
  grid-template-columns: 290px minmax(0, 1fr);
  align-items: start;
  gap: 24px;
}
.account-page__layout > *,
.account-page__main {
  min-width: 0;
}
.account-page__main {
  display: grid;
  gap: 22px;
}
.account-profile,
.account-panel {
  background: var(--bg-elev);
  border: 1px solid var(--border);
  border-radius: 15px;
}
.account-profile {
  padding: 25px 22px 22px;
  border-top: 3px solid var(--account-coral);
}
.account-section-heading {
  display: flex;
  align-items: center;
  gap: 9px;
}
.account-section-heading > svg {
  flex-shrink: 0;
  color: var(--account-coral);
}
.account-section-heading h2 {
  margin: 0;
  font-size: 17px;
  font-weight: 600;
  line-height: 1.65;
}
.account-profile__identity {
  display: flex;
  align-items: center;
  gap: 13px;
  margin: 25px 0;
  min-width: 0;
}
.account-profile__identity > div {
  min-width: 0;
}
.account-profile__avatar {
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  flex-shrink: 0;
  border-radius: 16px;
  background: #173f49;
  color: #f7efe1;
  font-size: 23px;
  font-weight: 600;
}
.account-profile__identity h3 {
  margin: 0 0 5px;
  font-size: 17px;
  font-weight: 600;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.account-profile__identity p {
  margin: 0;
  font-size: 12px;
  line-height: 1.8;
  color: var(--text-soft);
  overflow-wrap: anywhere;
}
.account-profile__facts {
  margin: 0;
}
.account-profile__facts > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 15px;
  padding: 14px 0;
  border-top: 1px dashed var(--border);
  font-size: 12px;
  line-height: 1.8;
}
.account-profile__facts dt {
  color: var(--text-soft);
}
.account-profile__facts dd {
  margin: 0;
  font-weight: 500;
  text-align: right;
}
.account-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 9px;
  border-radius: 7px;
  background: var(--accent-soft);
  color: var(--accent-text);
  font-size: 11px;
  font-weight: 500;
  line-height: 1.5;
  white-space: nowrap;
}
.account-status > span {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
}
.account-status--muted {
  background: var(--bg-inset);
  color: var(--text-soft);
}
.account-profile__back {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  margin-top: 22px;
  padding: 12px 13px;
  border: 1px solid var(--border-strong);
  border-radius: 9px;
  color: var(--text);
  font-size: 12px;
  line-height: 1.5;
}
.account-profile__back > svg:last-child {
  margin-left: auto;
}
.account-profile__back:hover {
  border-color: var(--accent);
  color: var(--accent-text);
}
.account-panel {
  padding: 26px;
}
.account-panel__heading {
  margin-bottom: 21px;
}
.account-panel__heading > p {
  margin: 5px 0 0 28px;
  font-size: 12px;
  line-height: 1.9;
  color: var(--text-soft);
}
.account-methods {
  display: grid;
  gap: 12px;
  list-style: none;
  margin: 0;
  padding: 0;
}
.account-method {
  display: flex;
  align-items: center;
  gap: 13px;
  min-width: 0;
  padding: 17px 16px;
  border: 1px solid var(--border);
  border-radius: 11px;
  background: var(--bg-soft);
}
.account-method__icon {
  display: grid;
  place-items: center;
  width: 39px;
  height: 39px;
  flex-shrink: 0;
  border: 1px solid var(--border);
  border-radius: 11px;
  background: var(--bg-elev);
  color: var(--text);
  font-size: 18px;
}
.account-method__copy {
  flex: 1;
  min-width: 0;
}
.account-method__copy h3 {
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.5;
}
.account-method__copy p {
  margin: 0;
  color: var(--text-soft);
  font-size: 12px;
  line-height: 1.8;
  overflow-wrap: anywhere;
}
.account-method__date {
  display: block;
  font-size: 11px;
  color: var(--text-faint);
}
.account-method__action {
  flex-shrink: 0;
}
.account-password-form {
  display: grid;
  gap: 19px;
}
.account-field {
  display: grid;
  gap: 8px;
  min-width: 0;
}
.account-field > label {
  display: flex;
  align-items: center;
  gap: 5px;
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
  line-height: 1.6;
}
.account-field > label > span {
  color: var(--account-coral);
}
.account-field > input {
  width: 100%;
  min-width: 0;
  min-height: 44px;
  padding: 11px 13px;
  border: 1px solid var(--border-strong);
  border-radius: 9px;
  background: var(--bg-elev);
  color: var(--text);
  font: inherit;
  font-size: 13px;
  line-height: 1.6;
}
.account-field > input::placeholder {
  color: var(--text-faint);
}
.account-field > input:focus {
  border-color: var(--accent);
  outline: 2px solid var(--accent-ring);
  outline-offset: 1px;
}
.account-field > small {
  color: var(--text-soft);
  font-size: 11px;
  line-height: 1.8;
}
.account-password-visibility {
  display: inline-flex;
  align-items: center;
  justify-self: start;
  gap: 8px;
  color: var(--text-soft);
  font-size: 12px;
  line-height: 1.8;
}
.account-password-visibility > input {
  width: 15px;
  height: 15px;
  margin: 0;
  accent-color: var(--accent);
}
.account-form-error {
  margin: 0;
  padding: 11px 13px;
  border-radius: 8px;
  background: var(--accent-soft);
  color: var(--danger, #bd4237);
  font-size: 12px;
  line-height: 1.9;
  overflow-wrap: anywhere;
}
.account-password-form__footer {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px 17px;
  padding-top: 19px;
  border-top: 1px solid var(--border);
}
.account-password-form__footer > span {
  color: var(--text-soft);
  font-size: 11px;
  line-height: 1.8;
}
.account-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 40px;
  padding: 10px 15px;
  border: 1px solid var(--border-strong);
  border-radius: 9px;
  background: var(--bg-elev);
  color: var(--text);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.5;
}
.account-button:not(:disabled):hover {
  border-color: var(--accent);
  color: var(--accent-text);
}
.account-button--primary {
  min-height: 44px;
  padding: 12px 19px;
  border-color: #173f49;
  background: #173f49;
  color: #f7efe1;
}
.account-button--primary:not(:disabled):hover {
  border-color: #285c62;
  background: #285c62;
  color: #f7efe1;
}
.account-button--subtle {
  min-height: 32px;
  padding: 7px 10px;
  font-size: 11px;
}
.account-button:disabled,
.account-field > input:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
@container account-page (max-width: 850px) {
  .account-page__layout {
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
  }
  .account-profile {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(240px, 1fr);
    gap: 0 28px;
    align-items: start;
  }
  .account-profile > .account-section-heading {
    grid-column: 1;
  }
  .account-profile__identity {
    grid-column: 1;
    margin: 20px 0 0;
  }
  .account-profile__facts {
    grid-column: 2;
    grid-row: 1 / 4;
  }
  .account-profile__back {
    grid-column: 1;
    margin-top: 20px;
  }
}
@media (max-width: 760px) {
  .account-page {
    padding: 24px 18px 36px;
  }
  .account-page__heading {
    margin-bottom: 21px;
  }
  .account-page__heading h1 {
    font-size: 25px;
  }
}
@container account-page (max-width: 560px) {
  .account-profile {
    display: block;
    padding: 21px 19px;
  }
  .account-profile__identity {
    margin: 22px 0;
  }
  .account-profile__back {
    margin-top: 19px;
  }
  .account-panel {
    padding: 21px 19px;
  }
  .account-panel__heading > p {
    margin-left: 0;
  }
  .account-method {
    gap: 10px;
    padding: 14px 12px;
    flex-wrap: wrap;
  }
  .account-method__copy {
    flex-basis: calc(100% - 60px);
  }
  .account-method > .account-status,
  .account-method__action {
    margin-left: 49px;
  }
  .account-method__icon {
    width: 35px;
    height: 35px;
    font-size: 17px;
  }
  .account-field > input {
    font-size: 16px;
  }
  .account-password-form__footer {
    align-items: flex-start;
    flex-direction: column;
    gap: 11px;
  }
  .account-button--primary {
    width: 100%;
  }
  .account-password-visibility {
    min-height: 30px;
  }
}
</style>
