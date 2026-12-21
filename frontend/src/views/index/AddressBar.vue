<script setup>
import { onMounted, ref } from 'vue'
import { useScopedI18n } from '@/i18n/app'
import { useRouter } from 'vue-router'
import { User, ExchangeAlt } from '@vicons/fa'

import { useGlobalState } from '../../store'
import { api } from '../../api'
import Login from '../common/Login.vue'
import TelegramAddress from './TelegramAddress.vue'
import LocalAddress from './LocalAddress.vue'
import AddressManagement from '../user/AddressManagement.vue'
import { getRouterPathWithLang } from '../../utils'
import { useHomeThemeStyle } from '../../utils/home-theme'
import AddressSelect from '../../components/AddressSelect.vue'
import AddressCredentialModal from '../../components/AddressCredentialModal.vue'
import AutoChangeAddressButton from '../../components/AutoChangeAddressButton.vue'

const router = useRouter()
const themeStyle = useHomeThemeStyle()

const {
    jwt, settings, showAddressCredential,
    isTelegram, addressPassword, showUserSystem, showUserMailboxes
} = useGlobalState()

const { locale, t } = useScopedI18n('views.index.AddressBar')
const { t: addressT } = useScopedI18n('components.AddressSelect')

const showAddressManage = ref(false)

const onUserLogin = async () => {
    await router.push(getRouterPathWithLang("/user", locale.value))
}

onMounted(async () => {
    await api.getSettings();
});
</script>

<template>
    <div class="address-bar-root" :style="themeStyle">
        <div v-if="!settings.fetched" class="address-skeleton">
            <n-skeleton text style="width: 28%; height: 18px;" />
            <n-skeleton text :repeat="2" style="margin-top: 12px;" />
            <n-skeleton style="height: 40px; margin-top: 18px; border-radius: 999px;" />
        </div>
        <div v-else-if="settings.address" class="address-hero">
            <div class="address-hero__head">
                <div class="address-hero__badge">
                    <span class="address-hero__dot"></span>
                    <span>{{ addressT('currentMailbox') }}</span>
                </div>
                <div class="address-hero__actions">
                    <AutoChangeAddressButton size="medium" />
                    <n-button class="address-manage" size="medium" secondary round
                        @click="showAddressManage = true">
                        <template #icon>
                            <n-icon :component="ExchangeAlt" />
                        </template>
                        {{ t('addressManage') }}
                    </n-button>
                </div>
            </div>
            <AddressSelect size="medium" />
        </div>
        <div v-else-if="isTelegram" class="address-surface">
            <TelegramAddress />
        </div>
        <div v-else-if="showUserMailboxes" class="address-surface">
            <AddressManagement />
        </div>
        <div v-else class="address-auth">
            <n-card :bordered="false" class="address-auth__card">
                <n-alert v-if="jwt" type="warning" :show-icon="false" :bordered="false" closable>
                    <span>{{ t('fetchAddressError') }}</span>
                </n-alert>
                <Login />
                <n-divider v-if="showUserSystem" />
                <n-button v-if="showUserSystem" @click="onUserLogin" type="primary" block secondary strong round>
                    <template #icon>
                        <n-icon :component="User" />
                    </template>
                    {{ t('userCenter') }}
                </n-button>
            </n-card>
        </div>
        <AddressCredentialModal v-model:show="showAddressCredential" :address="settings.address" :jwt="jwt"
            :address-password="addressPassword" />
        <n-modal v-model:show="showAddressManage" preset="card" :title="t('addressManage')"
            style="width: 720px; max-width: calc(100vw - 32px);">
            <TelegramAddress v-if="isTelegram" />
            <AddressManagement v-else-if="showUserMailboxes" />
            <LocalAddress v-else />
        </n-modal>
    </div>
</template>

<style scoped>
.address-bar-root {
    width: 100%;
}

.address-skeleton,
.address-hero,
.address-auth__card,
.address-surface :deep(.n-card) {
    border-radius: 20px;
    border: 1px solid var(--home-border, #e0e0e6);
    background: var(--home-card, #ffffff);
    box-shadow: var(--home-shadow, 0 1px 2px rgba(0, 0, 0, 0.08));
}

.address-skeleton {
    padding: 20px;
    text-align: start;
}

.address-hero {
    position: relative;
    overflow: hidden;
    padding: 18px 20px 20px;
    text-align: start;
    background:
        radial-gradient(90% 150% at 100% 0%, color-mix(in srgb, var(--home-primary, #18a058) 13%, transparent) 0%, transparent 56%),
        linear-gradient(180deg, color-mix(in srgb, var(--home-primary, #18a058) 4%, var(--home-card, #ffffff)) 0%, var(--home-card, #ffffff) 62%);
}

.address-hero::before {
    content: '';
    position: absolute;
    inset-block: 0;
    inset-inline-start: 0;
    width: 4px;
    background: linear-gradient(180deg, var(--home-primary, #18a058), color-mix(in srgb, var(--home-primary, #18a058) 25%, transparent));
}

.address-hero__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    margin-bottom: 14px;
}

.address-hero__badge {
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

.address-hero__dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--home-primary, #18a058);
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--home-primary, #18a058) 18%, transparent);
}

.address-hero__actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
}

.address-manage {
    flex: 0 0 auto;
    white-space: nowrap;
}

.address-hero :deep(.address-row) {
    justify-content: flex-start;
}

.address-hero :deep(.address-select) {
    max-width: none;
}

.address-surface {
    width: 100%;
    max-width: 960px;
    margin: 0 auto;
    text-align: start;
}

.address-auth {
    display: flex;
    justify-content: center;
    padding: 4px 0 20px;
}

.address-auth__card {
    width: 100%;
    max-width: 600px;
    text-align: start;
}

@media (max-width: 640px) {
    .address-hero {
        padding: 16px;
    }

    .address-hero__actions {
        width: 100%;
    }

    .address-hero__actions > * {
        flex: 1 1 auto;
    }
}
</style>
