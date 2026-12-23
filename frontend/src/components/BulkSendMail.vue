<script setup>
import { ref } from 'vue'
import { useMessage } from 'naive-ui'
import { SendRound } from '@vicons/material'
import { useScopedI18n } from '@/i18n/app'
import { useGlobalState } from '../store'
import { api } from '../api'
import { useHomeThemeStyle } from '../utils/home-theme'
import Turnstile from './Turnstile.vue'

const message = useMessage()
const themeStyle = useHomeThemeStyle()
const { openSettings } = useGlobalState()
const { t } = useScopedI18n('components.BulkSendMail')

const model = ref({
    toMail: '',
    count: 3,
    subject: '',
    content: '',
    fromName: '',
    toName: '',
    isHtml: false,
})
const cfToken = ref('')
const turnstileRef = ref(null)
const sending = ref(false)
const generatedAddresses = ref([])

const send = async () => {
    if (sending.value) return
    const toMail = `${model.value.toMail ?? ''}`.trim()
    const subject = `${model.value.subject ?? ''}`.trim()
    const content = `${model.value.content ?? ''}`
    const count = Number(model.value.count)

    if (!toMail) {
        message.error(t('toMailEmpty'))
        return
    }
    if (!subject) {
        message.error(t('subjectEmpty'))
        return
    }
    if (!content.trim()) {
        message.error(t('contentEmpty'))
        return
    }
    if (!Number.isInteger(count) || count < 1) {
        message.error(t('invalidCount'))
        return
    }
    if (openSettings.value.cfTurnstileSiteKey && !cfToken.value) {
        message.error(t('turnstileRequired'))
        return
    }

    sending.value = true
    try {
        const res = await api.fetch('/api/send_bulk_mail', {
            method: 'POST',
            body: JSON.stringify({
                to_mail: toMail,
                from_name: model.value.fromName,
                to_name: model.value.toName,
                subject,
                content,
                is_html: model.value.isHtml,
                count,
                cf_token: cfToken.value,
            }),
        })
        generatedAddresses.value = res?.addresses || []
        model.value.subject = ''
        model.value.content = ''
        message.success(t('success', { count: res?.count ?? count }))
    } catch (error) {
        message.error(error.message || 'error')
        turnstileRef.value?.refresh?.()
    } finally {
        sending.value = false
        cfToken.value = ''
        turnstileRef.value?.refresh?.()
    }
}
</script>

<template>
    <div class="bulk-send" :style="themeStyle">
        <div class="bulk-send__head">
            <h3>{{ t('title') }}</h3>
            <p>{{ t('description') }}</p>
        </div>

        <n-form class="bulk-send__form" label-placement="top" :model="model">
            <n-grid cols="1 m:2" responsive="screen" :x-gap="16">
                <n-grid-item>
                    <n-form-item :label="t('recipientAddress')" required
                        :label-props="{ for: 'bulk-send-recipient' }">
                        <n-input v-model:value="model.toMail" :input-props="{ id: 'bulk-send-recipient' }" />
                    </n-form-item>
                </n-grid-item>
                <n-grid-item>
                    <n-form-item :label="t('count')" required :label-props="{ for: 'bulk-send-count' }">
                        <n-input-number v-model:value="model.count" :min="1" :max="20" :step="1"
                            :input-props="{ id: 'bulk-send-count' }" class="bulk-send__count" />
                    </n-form-item>
                </n-grid-item>
                <n-grid-item>
                    <n-form-item :label="t('fromName')" :label-props="{ for: 'bulk-send-from-name' }">
                        <n-input v-model:value="model.fromName" :input-props="{ id: 'bulk-send-from-name' }" />
                    </n-form-item>
                </n-grid-item>
                <n-grid-item>
                    <n-form-item :label="t('toName')" :label-props="{ for: 'bulk-send-to-name' }">
                        <n-input v-model:value="model.toName" :input-props="{ id: 'bulk-send-to-name' }" />
                    </n-form-item>
                </n-grid-item>
            </n-grid>

            <n-form-item :label="t('subject')" required :label-props="{ for: 'bulk-send-subject' }">
                <n-input v-model:value="model.subject" :input-props="{ id: 'bulk-send-subject' }" />
            </n-form-item>

            <n-form-item :label="t('content')" required :label-props="{ for: 'bulk-send-content' }">
                <template #label-extra>
                    <n-checkbox v-model:checked="model.isHtml" size="small">{{ t('html') }}</n-checkbox>
                </template>
                <n-input v-model:value="model.content" type="textarea" :bordered="false"
                    :placeholder="t('contentPlaceholder')"
                    :input-props="{ id: 'bulk-send-content' }"
                    :autosize="{ minRows: 10, maxRows: 20 }" />
            </n-form-item>

            <Turnstile v-if="openSettings.cfTurnstileSiteKey" ref="turnstileRef" v-model:value="cfToken" />

            <div class="bulk-send__actions">
                <n-button type="primary" round :loading="sending" :disabled="sending" @click="send">
                    <template #icon><n-icon :component="SendRound" /></template>
                    {{ t('send') }}
                </n-button>
            </div>
        </n-form>

        <div v-if="generatedAddresses.length" class="bulk-send__result">
            <div class="bulk-send__result-title">{{ t('generatedAddresses') }} ({{ generatedAddresses.length }})</div>
            <div class="bulk-send__chips">
                <n-tag v-for="address in generatedAddresses" :key="address" round size="small" :bordered="false">
                    {{ address }}
                </n-tag>
            </div>
        </div>
    </div>
</template>

<style scoped>
.bulk-send {
    text-align: start;
}

.bulk-send__head h3 {
    margin: 0;
    font-size: 17px;
    font-weight: 700;
}

.bulk-send__head p {
    margin: 6px 0 16px;
    color: var(--home-text-3, #767c82);
    font-size: 13px;
    line-height: 1.6;
}

.bulk-send__count {
    width: 100%;
}

.bulk-send__actions {
    display: flex;
    justify-content: flex-end;
    margin-top: 4px;
}

.bulk-send__result {
    margin-top: 18px;
    padding-top: 14px;
    border-top: 1px solid var(--home-divider, #efeff5);
}

.bulk-send__result-title {
    margin-bottom: 10px;
    font-size: 13px;
    font-weight: 700;
    color: var(--home-text-2, #333639);
}

.bulk-send__chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

.bulk-send__chips :deep(.n-tag) {
    background: color-mix(in srgb, var(--home-primary, #18a058) 10%, transparent);
    color: var(--home-primary, #18a058);
}

.bulk-send :deep(.n-form-item-label__custom) {
    font-size: 12px;
}
</style>
