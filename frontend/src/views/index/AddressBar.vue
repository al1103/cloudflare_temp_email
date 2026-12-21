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
import AddressSelect from '../../components/AddressSelect.vue'
import AddressCredentialModal from '../../components/AddressCredentialModal.vue'
import AutoChangeAddressButton from '../../components/AutoChangeAddressButton.vue'

const router = useRouter()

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
    <div>
        <n-card :bordered="false" embedded v-if="!settings.fetched">
            <n-skeleton style="height: 50vh" />
        </n-card>
        <div v-else-if="settings.address">
            <div class="address-bar">
                <div class="address-bar__head">
                    <span class="address-bar__dot"></span>
                    <span class="address-bar__label">{{ addressT('currentMailbox') }}</span>
                </div>
                <AddressSelect>
                    <template #actions>
                        <AutoChangeAddressButton />
                        <n-button class="address-manage" size="small" tertiary type="primary" round
                            @click="showAddressManage = true">
                            <n-icon :component="ExchangeAlt" />
                            {{ t('addressManage') }}
                        </n-button>
                    </template>
                </AddressSelect>
            </div>
        </div>
        <div v-else-if="isTelegram">
            <TelegramAddress />
        </div>
        <div v-else-if="showUserMailboxes" class="center">
            <n-card :bordered="false" embedded style="max-width: 900px; width: 100%;">
                <AddressManagement />
            </n-card>
        </div>
        <div v-else class="center">
            <n-card :bordered="false" embedded style="max-width: 600px;">
                <n-alert v-if="jwt" type="warning" :show-icon="false" :bordered="false" closable>
                    <span>{{ t('fetchAddressError') }}</span>
                </n-alert>
                <Login />
                <n-divider v-if="showUserSystem" />
                <n-button v-if="showUserSystem" @click="onUserLogin" type="primary" block secondary strong>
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
            style="width: 720px;">
            <TelegramAddress v-if="isTelegram" />
            <AddressManagement v-else-if="showUserMailboxes" />
            <LocalAddress v-else />
        </n-modal>
    </div>
</template>

<style scoped>
.address-bar {
    margin: 12px 0;
    padding: 14px 16px 16px;
    border-radius: 16px;
    border: 1px solid var(--n-border-color, #e5e7eb);
    background: var(--n-color-embedded, #fafafa);
    background:
        radial-gradient(120% 150% at 0% 0%, color-mix(in srgb, var(--n-primary-color, #18a058) 14%, transparent) 0%, transparent 58%),
        var(--n-color-embedded, #fafafa);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.03);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.03), 0 10px 28px -22px color-mix(in srgb, var(--n-primary-color, #18a058) 55%, transparent);
}

.address-bar__head {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    margin-bottom: 10px;
}

.address-bar__dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--n-primary-color, #18a058);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--n-primary-color, #18a058) 18%, transparent);
}

.address-bar__label {
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--n-text-color-3, #8c8c8c);
}

.n-card {
    margin-top: 10px;
}

.center {
    display: flex;
    text-align: start;
    place-items: center;
    justify-content: center;
    margin: 20px;
}

.address-manage {
    flex: 0 0 auto;
    white-space: nowrap;
}

</style>
