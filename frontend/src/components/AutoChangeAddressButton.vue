<script setup>
import { computed, ref, watch } from 'vue'
import { useScopedI18n } from '@/i18n/app'
import { useMessage } from 'naive-ui'
import { SyncAlt } from '@vicons/fa'

import Turnstile from './Turnstile.vue'
import { useGlobalState } from '../store'
import { api } from '../api'
import { applyCreatedAddress, canCreateNewAddress, createRandomAddress } from '../utils/address-auto-create'
import { useHomeThemeStyle } from '../utils/home-theme'

const props = defineProps({
    size: {
        type: String,
        default: 'small',
    },
    tertiary: {
        type: Boolean,
        default: false,
    },
    type: {
        type: String,
        default: 'primary',
    },
})

const emit = defineEmits(['changed'])

const message = useMessage()
const { t } = useScopedI18n('components.AutoChangeAddress')
const themeStyle = useHomeThemeStyle()

const {
    jwt, settings, openSettings, userSettings, userJwt, addressPassword,
    isTelegram, telegramApp
} = useGlobalState()

const loading = ref(false)
const showTurnstile = ref(false)
const cfToken = ref('')
const turnstileRef = ref(null)
let autoSubmitPending = false

const canAutoCreate = computed(() => canCreateNewAddress(openSettings.value, userSettings.value))
const turnstileRequired = computed(() => !!openSettings.value.cfTurnstileSiteKey)

const createAddress = async (token) => {
    loading.value = true
    try {
        const result = await createRandomAddress({
            openSettings: openSettings.value,
            userSettings: userSettings.value,
            currentAddress: settings.value.address,
            turnstileEnabled: turnstileRequired.value,
            cfToken: token,
            isTelegram: isTelegram.value,
            telegramApp: telegramApp.value,
        })
        if (!result.created) {
            if (result.reason === 'turnstile') {
                message.warning(t('turnstileRequired'))
            } else {
                message.warning(t('disabled'))
            }
            return false
        }
        await applyCreatedAddress({
            res: result.res,
            jwt,
            addressPassword,
            api,
            bindUserAddress: userJwt.value ? () => api.bindUserAddress() : null,
        })
        message.success(t('success'))
        emit('changed', result.res)
        return true
    } catch (error) {
        message.error(error.message || 'error')
        return false
    } finally {
        loading.value = false
    }
}

const onClick = async () => {
    if (loading.value) return
    if (!turnstileRequired.value) {
        await createAddress('')
        return
    }
    cfToken.value = ''
    autoSubmitPending = true
    showTurnstile.value = true
}

const confirmTurnstile = async () => {
    if (!cfToken.value) {
        message.warning(t('turnstileRequired'))
        return
    }
    const ok = await createAddress(cfToken.value)
    if (ok) {
        showTurnstile.value = false
    } else {
        cfToken.value = ''
        turnstileRef.value?.refresh?.()
    }
}

watch(cfToken, async (token) => {
    if (!token || !showTurnstile.value || !autoSubmitPending || loading.value) return
    autoSubmitPending = false
    await confirmTurnstile()
})

watch(showTurnstile, (show) => {
    if (!show) {
        autoSubmitPending = false
        cfToken.value = ''
    }
})
</script>

<template>
    <template v-if="canAutoCreate">
        <n-button class="auto-change-address" :size="props.size" :tertiary="props.tertiary" :type="props.type"
            round strong :loading="loading" :style="themeStyle" @click="onClick">
            <template #icon>
                <n-icon :component="SyncAlt" class="auto-change-address__icon" />
            </template>
            {{ t('button') }}
        </n-button>
        <n-modal v-model:show="showTurnstile" preset="card" :title="t('title')" style="max-width: 480px;">
            <n-flex vertical align="center" :size="16">
                <Turnstile ref="turnstileRef" v-model:value="cfToken" />
                <n-button type="primary" round strong :loading="loading" :disabled="!cfToken" @click="confirmTurnstile">
                    {{ t('confirm') }}
                </n-button>
            </n-flex>
        </n-modal>
    </template>
</template>

<style scoped>
.auto-change-address {
    flex: 0 0 auto;
    white-space: nowrap;
    box-shadow: 0 6px 16px -8px rgba(24, 160, 88, 0.55);
    box-shadow: 0 6px 16px -8px color-mix(in srgb, var(--home-primary, #18a058) 70%, transparent);
    transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.auto-change-address:not(:disabled):hover {
    transform: translateY(-1px);
    box-shadow: 0 10px 20px -10px rgba(24, 160, 88, 0.65);
    box-shadow: 0 10px 20px -10px color-mix(in srgb, var(--home-primary, #18a058) 80%, transparent);
}

.auto-change-address:not(:disabled):active {
    transform: translateY(0);
}

.auto-change-address__icon {
    transition: transform 0.35s ease;
}

.auto-change-address:not(:disabled):hover .auto-change-address__icon {
    transform: rotate(180deg);
}
</style>
