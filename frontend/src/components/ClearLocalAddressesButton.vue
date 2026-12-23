<script setup>
import { ref } from 'vue'
import { useMessage } from 'naive-ui'
import { useLocalStorage } from '@vueuse/core'
import { DeleteForeverRound } from '@vicons/material'
import { useScopedI18n } from '@/i18n/app'
import { useGlobalState } from '../store'

const props = defineProps({
  size: {
    type: String,
    default: 'medium',
  },
})

const message = useMessage()
const { jwt, addressPassword } = useGlobalState()
const { t } = useScopedI18n('components.AddressSelect')
const localAddressCache = useLocalStorage('LocalAddressCache', [])
const clearing = ref(false)

const clearLocalAddresses = () => {
  if (clearing.value) return
  clearing.value = true
  try {
    localAddressCache.value = []
    jwt.value = ''
    addressPassword.value = ''
    message.success(t('clearLocalAddressesSuccess'))
    location.reload()
  } catch (error) {
    message.error(error.message || 'error')
    clearing.value = false
  }
}
</script>

<template>
  <n-popconfirm :positive-text="t('clearLocalAddresses')" @positive-click="clearLocalAddresses">
    <template #trigger>
      <n-button :size="props.size" type="warning" secondary round :loading="clearing" :disabled="clearing">
        <template #icon>
          <n-icon :component="DeleteForeverRound" />
        </template>
        {{ t('clearLocalAddresses') }}
      </n-button>
    </template>
    {{ t('clearLocalAddressesConfirm') }}
  </n-popconfirm>
</template>
