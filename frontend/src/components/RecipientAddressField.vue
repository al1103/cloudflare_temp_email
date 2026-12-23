<script setup>
import { computed, ref, watch } from 'vue'
import { AlternateEmailRound } from '@vicons/material'
import { useScopedI18n } from '@/i18n/app'
import { api } from '../api'
import { buildRecipientMailboxOptions, fetchBoundMailboxOptions } from '../utils/recipient-mailboxes'

const props = defineProps({
  value: {
    type: String,
    default: '',
  },
  senderAddress: {
    type: String,
    default: '',
  },
  /** Preloaded bound addresses, used in the user account composer. */
  addressOptions: {
    type: Array,
    default: null,
  },
  inputId: {
    type: String,
    default: 'send-mail-recipient-address',
  },
  allowOwnMailboxes: {
    type: Boolean,
    default: true,
  },
})

const emit = defineEmits(['update:value'])
const message = useMessage()
const { t } = useScopedI18n('views.index.SendMail')

const showPicker = ref(false)
const loading = ref(false)
const loaded = ref(false)
const fetchedOptions = ref([])
const filter = ref('')

const options = computed(() => props.addressOptions
  ? buildRecipientMailboxOptions(props.addressOptions, props.senderAddress)
  : fetchedOptions.value)

const filteredOptions = computed(() => {
  const keyword = filter.value.trim().toLowerCase()
  if (!keyword) return options.value
  return options.value.filter((option) => option.label.toLowerCase().includes(keyword))
})

const loadOwnMailboxes = async () => {
  if (props.addressOptions || loading.value || loaded.value) return
  loading.value = true
  try {
    fetchedOptions.value = await fetchBoundMailboxOptions(api.fetch, props.senderAddress)
    loaded.value = true
  } catch (error) {
    message.error(error.message || 'error')
  } finally {
    loading.value = false
  }
}

const handleShowChange = (show) => {
  showPicker.value = show
  if (show) {
    filter.value = ''
    loadOwnMailboxes()
  }
}

const selectOption = (address) => {
  emit('update:value', address)
  showPicker.value = false
  filter.value = ''
}

watch(() => props.senderAddress, () => {
  loaded.value = false
  fetchedOptions.value = []
})
</script>

<template>
  <n-input-group>
    <n-input :value="value" :input-props="{ id: inputId }"
      @update:value="emit('update:value', $event)" />
    <n-popover v-if="allowOwnMailboxes" :show="showPicker" trigger="click" placement="bottom-end"
      @update:show="handleShowChange">
      <template #trigger>
        <n-button class="recipient-picker-trigger" :loading="loading" :title="t('myMailboxes')">
          <template #icon><n-icon :component="AlternateEmailRound" /></template>
          {{ t('myMailboxes') }}
        </n-button>
      </template>
      <div class="recipient-picker">
        <n-input v-model:value="filter" size="small" clearable :placeholder="t('searchMailboxes')" />
        <n-scrollbar v-if="filteredOptions.length" class="recipient-picker__list">
          <n-button v-for="option in filteredOptions" :key="option.value" text
            class="recipient-picker__option" @click="selectOption(option.value)">
            {{ option.label }}
          </n-button>
        </n-scrollbar>
        <div v-else class="recipient-picker__empty">
          <n-empty :description="t('noOtherMailboxes')" size="small" />
        </div>
      </div>
    </n-popover>
  </n-input-group>
</template>

<style scoped>
.recipient-picker-trigger {
  flex: none;
}

.recipient-picker {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 280px;
  max-width: 80vw;
}

.recipient-picker__list {
  max-height: 220px;
}

.recipient-picker__option {
  display: flex;
  justify-content: flex-start;
  width: 100%;
  padding-inline: 8px;
  text-align: start;
  white-space: normal;
  overflow-wrap: anywhere;
}

.recipient-picker__empty {
  padding: 8px 0;
}
</style>
