<script setup>
import { ref, onMounted, computed, watch, onBeforeUnmount } from 'vue'
import { useScopedI18n } from '@/i18n/app'
import { useMessage } from 'naive-ui'
import {
    ExitToAppFilled,
    ContentCopyFilled,
    RefreshFilled,
    ArrowBackIosNewFilled,
    ArrowForwardIosFilled,
    SettingsFilled,
    SendRound
} from '@vicons/material'

import { useGlobalState } from '../../store'
import { api } from '../../api'
import Login from '../common/Login.vue'
import AccountSettings from './AccountSettings.vue'
import { processItem } from '../../utils/email-parser'
import { useHomeThemeStyle } from '../../utils/home-theme'
import MailContentRenderer from '../../components/MailContentRenderer.vue'
import AddressSelect from '../../components/AddressSelect.vue'
import AddressCredentialModal from '../../components/AddressCredentialModal.vue'
import AutoChangeAddressButton from '../../components/AutoChangeAddressButton.vue'
import ClearLocalAddressesButton from '../../components/ClearLocalAddressesButton.vue'
import BulkSendMail from '../../components/BulkSendMail.vue'

const { jwt, settings, useSimpleIndex, showAddressCredential, openSettings, loading, inboxShowTotal, addressPassword } = useGlobalState()
const message = useMessage()
const themeStyle = useHomeThemeStyle()

// 邮件数据
const currentPage = ref(1)
const totalCount = ref(0)
const hasMore = ref()
let requestedPage = null
const currentMail = ref(null)
const mailTranslation = ref(null)
watch(() => currentMail.value?.id, () => { mailTranslation.value = null; })
const showAccountSettingsCard = ref(false)
const showBulkSendCard = ref(false)
const accountSettingsCard = ref(null)
const currentAutoRefreshInterval = ref(60)
const timer = ref(null)

const { t } = useScopedI18n('views.index.SimpleIndex')
const { t: addressT } = useScopedI18n('components.AddressSelect')

const onAutoAddressChanged = async () => {
    currentPage.value = 1
    currentAutoRefreshInterval.value = 60
    await fetchMails()
}

const openAccountSettings = () => {
    mailTranslation.value = null
    showAccountSettingsCard.value = true
}

// 复制地址
const copyAddress = async () => {
    try {
        await navigator.clipboard.writeText(settings.value.address)
        message.success(t('addressCopied'))
    } catch (error) {
        message.error('复制失败')
    }
}

// 获取邮件数据
const fetchMails = async () => {
    if (!settings.value.address) return
    const request = { page: currentPage.value }
    requestedPage = request
    try {
        const pagination = inboxShowTotal.value ? '' : '&pagination=simple'
        const { results, count, hasMore: more } = await api.fetch(`/api/mails?limit=1&offset=${request.page - 1}${pagination}`)
        if (requestedPage !== request) return
        if (typeof more === 'boolean' && !results.length && request.page > 1) {
            currentPage.value = 1
            return
        }
        const rawMail = results && results.length > 0 ? results[0] : null
        const mail = rawMail ? await processItem(rawMail) : null
        if (requestedPage !== request) return
        if (typeof count === 'number' && (request.page === 1 || count > 0)) totalCount.value = count
        hasMore.value = typeof more === 'boolean' ? more : undefined
        currentMail.value = mail
        return true
    } catch (error) {
        if (requestedPage !== request) return
        console.error('Failed to fetch mails:', error)
        message.error('获取邮件失败')
    } finally {
        if (requestedPage === request) requestedPage = null
    }
}

const toggleCurrentMailUnread = async () => {
    if (!currentMail.value || !openSettings.value.enableMailReadStatus) return
    const mail = currentMail.value
    const previousValue = mail.is_unread
    const isUnread = previousValue !== 1
    mail.is_unread = isUnread ? 1 : 0
    try {
        await api.fetch(`/api/mails/${mail.id}/read`, {
            method: 'PATCH',
            body: JSON.stringify({ isUnread }),
            showLoading: false
        })
        message.success(t('readStatusUpdated'))
    } catch {
        mail.is_unread = previousValue
    }
}

// 删除邮件
const deleteMail = async () => {
    if (!currentMail.value) return;
    try {
        await api.fetch(`/api/mails/${currentMail.value.id}`, { method: 'DELETE' });
        message.success(t('deleteSuccess'));
        currentMail.value = null;
        await refreshMails();
    } catch (error) {
        console.error('Failed to delete mail:', error);
        message.error('删除邮件失败');
    }
}

// 刷新邮件
const refreshMails = async () => {
    if (loading.value) return
    currentPage.value = 1
    showAccountSettingsCard.value = false
    currentAutoRefreshInterval.value = 60
    if (!(await fetchMails())) return
    message.success(t('refreshSuccess'))
}

// 分页控制
const currentPageDisplay = computed(() => currentPage.value)
const totalPages = computed(() => Math.max(1, totalCount.value))
const canGoPrev = computed(() => currentPage.value > 1)
const canGoNext = computed(() => hasMore.value ?? (currentPage.value < totalPages.value))
const isFirstPage = computed(() => currentPage.value === 1)

const prevPage = async () => {
    if (canGoPrev.value) {
        currentPage.value--
    }
}

const nextPage = async () => {
    if (canGoNext.value) {
        currentPage.value++
    }
}

// 监听页面变化
watch(currentPage, () => {
    if (requestedPage?.page !== currentPage.value) fetchMails()
})

onMounted(async () => {
    // 启动自动刷新
    timer.value = setInterval(async () => {
        if (!isFirstPage.value) {
            currentAutoRefreshInterval.value = 60
            return
        }
        if (accountSettingsCard.value?.$el.querySelector('[data-custom-model-editing]')) return

        if (--currentAutoRefreshInterval.value <= 0) {
            await refreshMails()
        }
    }, 1000)
    await api.getSettings()
    if (timer.value !== null) await fetchMails()
})

onBeforeUnmount(() => {
    clearInterval(timer.value)
    timer.value = null
    requestedPage = null
})
</script>

<template>
    <div class="simple-page" :style="themeStyle">
        <div v-if="!settings.address" class="simple-auth">
            <n-card :bordered="false" class="simple-auth__card">
                <Login />
            </n-card>
        </div>

        <div v-else class="simple-main">
            <div class="simple-hero">
                <div class="simple-hero__head">
                    <div class="simple-hero__badge">
                        <span class="simple-hero__dot"></span>
                        <span>{{ addressT('currentMailbox') }}</span>
                    </div>
                    <AutoChangeAddressButton size="medium" @changed="onAutoAddressChanged" />
                </div>
                <AddressSelect :showCopy="false" size="medium" />
            </div>

            <div class="simple-toolbar">
                <n-flex justify="center" :size="[8, 8]" :wrap="true">
                    <n-button @click="refreshMails" :loading="loading" type="primary" secondary round size="medium">
                        <template #icon>
                            <n-icon>
                                <RefreshFilled />
                            </n-icon>
                        </template>
                        {{ t('refreshMails') }}
                    </n-button>
                    <n-button @click="copyAddress" tertiary round size="medium">
                        <template #icon>
                            <n-icon>
                                <ContentCopyFilled />
                            </n-icon>
                        </template>
                        {{ t('copyAddress') }}
                    </n-button>
                    <ClearLocalAddressesButton size="medium" />
                    <n-button v-if="openSettings.enableSendMail" @click="showBulkSendCard = !showBulkSendCard"
                        tertiary round size="medium">
                        <template #icon>
                            <n-icon>
                                <SendRound />
                            </n-icon>
                        </template>
                        {{ t('bulkSend') }}
                    </n-button>
                    <n-button @click="useSimpleIndex = false" tertiary round size="medium">
                        <template #icon>
                            <n-icon>
                                <ExitToAppFilled />
                            </n-icon>
                        </template>
                        {{ t('exitSimpleIndex') }}
                    </n-button>
                    <n-button @click="openAccountSettings" tertiary round size="medium">
                        <template #icon>
                            <n-icon>
                                <SettingsFilled />
                            </n-icon>
                        </template>
                        {{ t('mailboxSettings') }}
                    </n-button>
                </n-flex>
                <div v-if="isFirstPage" class="simple-refresh-hint">
                    <n-text depth="3" size="12">
                        {{ t('refreshAfter', { msg: Math.max(0, currentAutoRefreshInterval) }) }}
                    </n-text>
                </div>
            </div>

            <!-- 账户设置卡片 -->
            <n-card v-if="showAccountSettingsCard" ref="accountSettingsCard" :bordered="false" closable
                class="simple-panel simple-settings-panel"
                @close="showAccountSettingsCard = false" :title="t('mailboxSettings')">
                <AccountSettings />
            </n-card>

            <n-card v-else-if="showBulkSendCard" :bordered="false" closable
                class="simple-panel" @close="showBulkSendCard = false" :title="t('bulkSend')">
                <BulkSendMail />
            </n-card>

            <n-card v-else :bordered="false" class="simple-panel simple-mail-panel">
                <div v-if="hasMore === undefined ? totalCount > 1 : (!isFirstPage || hasMore)" class="simple-pagination">
                    <n-flex justify="space-between" align="center">
                        <n-button @click="prevPage" :disabled="!canGoPrev" text size="small">
                            <template #icon>
                                <n-icon>
                                    <ArrowBackIosNewFilled />
                                </n-icon>
                            </template>
                            {{ t('prevPage') }}
                        </n-button>
                        <n-text v-if="hasMore === undefined" size="small">
                            {{ t('mailCount', { current: currentPageDisplay, total: totalCount }) }}
                        </n-text>
                        <n-button @click="nextPage" :disabled="!canGoNext" text size="small" icon-placement="right">
                            <template #icon>
                                <n-icon>
                                    <ArrowForwardIosFilled />
                                </n-icon>
                            </template>
                            {{ t('nextPage') }}
                        </n-button>
                    </n-flex>
                </div>

                <div v-if="!currentMail" class="no-mail">
                    <n-empty :description="t('noMails')" />
                </div>
                <div v-else class="simple-mail-content">
                    <h3 v-if="mailTranslation?.subject ?? currentMail.subject"
                        :class="{ 'mail-title-unread': openSettings.enableMailReadStatus && currentMail.is_unread === 1 }">
                        {{ mailTranslation?.subject ?? currentMail.subject }}
                    </h3>
                    <div style="margin-top: 16px;">
                        <MailContentRenderer v-model:translation="mailTranslation" :mail="currentMail" :showEMailTo="false" :showReply="false"
                            :enableUserDeleteEmail="openSettings.enableUserDeleteEmail" :showSaveS3="false"
                            :enableMailReadStatus="openSettings.enableMailReadStatus"
                            :enableMailProcessing="settings.enableMailProcessing || settings.enableCustomMailProcessing"
                            :onUpdateMailReadStatus="toggleCurrentMailUnread"
                            :onDelete="deleteMail" />
                    </div>
                </div>
            </n-card>
        </div>
        <AddressCredentialModal v-model:show="showAddressCredential" :address="settings.address" :jwt="jwt" :address-password="addressPassword" />
    </div>
</template>

<style scoped>
.simple-page {
    max-width: 920px;
    margin: 0 auto;
    padding: 4px 0 24px;
    text-align: start;
}

.simple-main {
    display: flex;
    flex-direction: column;
    gap: 16px;
}

.simple-auth {
    display: flex;
    justify-content: center;
}

.simple-auth__card,
.simple-panel {
    width: 100%;
    border-radius: 20px;
    border: 1px solid var(--home-border, #e0e0e6);
    background: var(--home-card, #ffffff);
    box-shadow: var(--home-shadow, 0 1px 2px rgba(0, 0, 0, 0.08));
}

.simple-auth__card {
    max-width: 600px;
}

.simple-hero {
    padding: 18px 20px 20px;
    border-radius: 20px;
    border: 1px solid var(--home-border, #e0e0e6);
    background: var(--home-card, #ffffff);
    background:
        radial-gradient(90% 150% at 0% 0%, color-mix(in srgb, var(--home-primary, #18a058) 13%, transparent) 0%, transparent 56%),
        linear-gradient(180deg, color-mix(in srgb, var(--home-primary, #18a058) 4%, var(--home-card, #ffffff)) 0%, var(--home-card, #ffffff) 62%);
    box-shadow: var(--home-shadow, 0 1px 2px rgba(0, 0, 0, 0.08));
}

.simple-hero__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    margin-bottom: 14px;
}

.simple-hero__badge {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--home-primary, #18a058) 11%, transparent);
    color: var(--home-primary, #18a058);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.03em;
    text-transform: uppercase;
}

.simple-hero__dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--home-primary, #18a058);
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--home-primary, #18a058) 18%, transparent);
}

.simple-hero :deep(.address-row) {
    justify-content: flex-start;
}

.simple-hero :deep(.address-select) {
    max-width: none;
}

.simple-toolbar {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
}

.simple-refresh-hint {
    text-align: center;
}

.simple-panel.n-card {
    margin-top: 0;
}

.simple-settings-panel :deep(.n-card-header__main) {
    font-weight: 700;
}

.simple-mail-panel {
    padding: 6px 6px 10px;
}

.simple-pagination {
    padding: 10px 10px 4px;
    border-bottom: 1px solid var(--home-divider, #efeff5);
}

.simple-mail-content {
    padding: 4px 10px 8px;
}

.simple-mail-content h3 {
    margin: 12px 0 0;
    font-size: 20px;
    font-weight: 700;
    line-height: 1.35;
    overflow-wrap: anywhere;
}

.no-mail {
    padding: 32px 0;
}

.mail-title-unread {
    font-weight: 700;
}

.mail-title-unread::before {
    display: inline-block;
    width: 7px;
    height: 7px;
    margin-inline-end: 8px;
    border-radius: 50%;
    background: var(--home-info, #2080f0);
    content: '';
    vertical-align: middle;
}

@media (max-width: 640px) {
    .simple-hero {
        padding: 16px;
    }

    .simple-hero__head > *:last-child {
        width: 100%;
    }
}
</style>
