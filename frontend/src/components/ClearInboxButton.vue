<script setup>
import { ref } from 'vue'
import { DeleteForeverRound } from '@vicons/material'
import { useScopedI18n } from '@/i18n/app'
import { useGlobalState } from '../store'
import { api } from '../api'

const props = defineProps({
  size: {
    type: String,
    default: 'medium',
  },
})

const emit = defineEmits(['cleared'])
const message = useMessage()
const { openSettings } = useGlobalState()
const { t } = useScopedI18n('views.index.AccountSettings')

const clearing = ref(false)
const clearInbox = async () => {
  if (clearing.value) return
  clearing.value = true
  try {
    await api.fetch('/api/clear_inbox', { method: 'DELETE' })
    message.success(t('success'))
    emit('cleared')
  } catch (error) {
    message.error(error.message || 'error')
  } finally {
    clearing.value = false
  }
}
</script>

<template>
  <n-popconfirm v-if="openSettings.enableUserDeleteEmail" :positive-text="t('clearInbox')"
    @positive-click="clearInbox">
    <template #trigger>
      <n-button :size="props.size" type="warning" secondary round :loading="clearing" :disabled="clearing">
        <template #icon>
          <n-icon :component="DeleteForeverRound" />
        </template>
        {{ t('clearInbox') }}
      </n-button>
    </template>
    {{ t('clearInboxConfirm') }}
  </n-popconfirm>
</template>
