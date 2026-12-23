<script setup>
import { watch, onMounted, ref, onBeforeUnmount, computed } from "vue";
import { useMessage, useThemeVars } from 'naive-ui'
import { useScopedI18n } from '@/i18n/app'
import { useGlobalState } from '../store'
import { CloudDownloadRound, ArrowBackIosNewFilled, ArrowForwardIosFilled, InboxRound, RefreshRound, SearchRound } from '@vicons/material'
import { useIsMobile } from '../utils/composables'
import { processItem } from '../utils/email-parser'
import { buildReplyModel, buildForwardModel } from '../utils/mail-actions'
import { useMailboxSplit } from '../utils/mailbox-split'
import { useHomeThemeStyle } from '../utils/home-theme'
import MailContentRenderer from "./MailContentRenderer.vue";
import MailSummary from "./MailSummary.vue";
import InboxPagination from "./InboxPagination.vue";
import ClearInboxButton from "./ClearInboxButton.vue";

const message = useMessage()
const themeVars = useThemeVars()
const themeStyle = useHomeThemeStyle()
const isMobile = useIsMobile()

const props = defineProps({
  enableUserDeleteEmail: {
    type: Boolean,
    default: false,
    required: false
  },
  showEMailTo: {
    type: Boolean,
    default: true,
    required: false
  },
  fetchMailData: {
    type: Function,
    default: () => { },
    required: true
  },
  deleteMail: {
    type: Function,
    default: () => { },
    required: false
  },
  showReply: {
    type: Boolean,
    default: false,
    required: false
  },
  showSaveS3: {
    type: Boolean,
    default: false,
    required: false
  },
  saveToS3: {
    type: Function,
    default: (mail_id, filename, blob) => { },
    required: false
  },
  showFilterInput: {
    type: Boolean,
    default: false,
    required: false
  },
  enableMailReadStatus: {
    type: Boolean,
    default: false
  },
  enableMailProcessing: Boolean,
  updateMailReadStatus: {
    type: Function,
    default: () => { }
  },
})

const localFilterKeyword = ref('')

const {
  isDark, mailboxSplitSize, mailListView, mailListPreviewLineClamp, indexTab, loading,
  autoRefresh, configAutoRefreshInterval, sendMailModel
} = useGlobalState()
const autoRefreshInterval = ref(configAutoRefreshInterval.value)
const rawData = ref([])
const timer = ref(null)

const count = ref(0)
const hasMore = ref()
const page = ref(1)
const pageSize = ref(20)
const canGoNextPage = computed(() => hasMore.value ?? (count.value > page.value * pageSize.value))

const mailListPreviewLineClampValue = computed(() => {
  const value = Number(mailListPreviewLineClamp.value)
  if (!Number.isFinite(value)) return 0
  return Math.min(5, Math.max(0, Math.round(value)))
})

// Computed property for filtered data (only filter current page)
const data = computed(() => {
  if (!localFilterKeyword.value || localFilterKeyword.value.trim() === '') {
    return rawData.value;
  }
  const keyword = localFilterKeyword.value.toLowerCase();
  return rawData.value.filter(mail => {
    // Search in subject, text, message fields
    const searchFields = [
      mail.subject || '',
      mail.text || '',
      mail.message || ''
    ].map(field => field.toLowerCase());
    return searchFields.some(field => field.includes(keyword));
  });
})

const openMail = (mail) => {
  curMail.value = mail
  if (mail?.is_unread !== 1 || !props.enableMailReadStatus) return
  mail.is_unread = 0
  void props.updateMailReadStatus(mail.id, false).catch(() => {
    mail.is_unread = 1
  })
}

const toggleCurrentMailUnread = async () => {
  if (!curMail.value || !props.enableMailReadStatus) return
  const mail = curMail.value
  const previousValue = mail.is_unread
  const isUnread = previousValue !== 1
  mail.is_unread = isUnread ? 1 : 0
  try {
    await props.updateMailReadStatus(mail.id, isUnread)
    message.success(t("success"))
  } catch {
    mail.is_unread = previousValue
  }
}

const canGoPrevMail = computed(() => {
  if (!curMail.value) return false
  const currentIndex = data.value.findIndex(mail => mail.id === curMail.value.id)
  return currentIndex > 0 || page.value > 1
})

const canGoNextMail = computed(() => {
  if (!curMail.value) return false
  const currentIndex = data.value.findIndex(mail => mail.id === curMail.value.id)
  return currentIndex < data.value.length - 1 || canGoNextPage.value
})

const prevMail = async () => {
  if (!canGoPrevMail.value) return
  const currentIndex = data.value.findIndex(mail => mail.id === curMail.value.id)

  if (currentIndex > 0) {
    openMail(data.value[currentIndex - 1])
  } else if (page.value > 1) {
    page.value--
    const refreshed = await refresh()
    if (refreshed && data.value.length > 0) {
      openMail(data.value[data.value.length - 1])
    }
  }
}

const nextMail = async () => {
  if (!canGoNextMail.value) return
  const currentIndex = data.value.findIndex(mail => mail.id === curMail.value.id)

  if (currentIndex < data.value.length - 1) {
    openMail(data.value[currentIndex + 1])
  } else if (canGoNextPage.value) {
    page.value++
    const refreshed = await refresh()
    if (refreshed && data.value.length > 0) {
      openMail(data.value[0])
    }
  }
}

const curMail = ref(null);
const mailTranslation = ref(null);
watch([() => curMail.value?.id, isMobile], () => { mailTranslation.value = null; });

const multiActionMode = ref(false)
const showMultiActionDownload = ref(false)
const showMultiActionDelete = ref(false)
const multiActionDownloadZip = ref({})
const multiActionDeleteProgress = ref({ percentage: 0, tip: '0/0' })

const { t } = useScopedI18n('components.MailBox')

const setupAutoRefresh = async (autoRefresh) => {
  // auto refresh every configAutoRefreshInterval seconds
  autoRefreshInterval.value = configAutoRefreshInterval.value;
  if (autoRefresh) {
    clearInterval(timer.value);
    timer.value = setInterval(async () => {
      if (loading.value) return;
      autoRefreshInterval.value--;
      if (autoRefreshInterval.value <= 0) {
        autoRefreshInterval.value = configAutoRefreshInterval.value;
        await backFirstPageAndRefresh();
      }
    }, 1000)
  } else {
    clearInterval(timer.value)
    timer.value = null
  }
}

watch(autoRefresh, async (autoRefresh, old) => {
  setupAutoRefresh(autoRefresh)
}, { immediate: true })

let loadedPage = { page: page.value, pageSize: pageSize.value }
let requestedPage = null
watch([page, pageSize], async ([page, pageSize]) => {
  if (requestedPage?.page === page && requestedPage.pageSize === pageSize) return
  if (loadedPage.page !== page || loadedPage.pageSize !== pageSize) {
    await refresh();
  }
})

const refresh = async () => {
  const pagination = { page: page.value, pageSize: pageSize.value }
  requestedPage = pagination
  try {
    const { results, count: totalCount, hasMore: more } = await props.fetchMailData(
      pagination.pageSize, (pagination.page - 1) * pagination.pageSize
    );
    if (requestedPage !== pagination) return false
    if (typeof more === 'boolean' && !results.length && pagination.page > 1) {
      await backFirstPageAndRefresh()
      return false
    }
    loading.value = true;
    const rows = await Promise.all(results.map(async (item) => {
      item.checked = false;
      return await processItem(item);
    }));
    if (requestedPage !== pagination) return false
    rawData.value = rows
    hasMore.value = typeof more === 'boolean' ? more : undefined
    loadedPage = pagination
    if (typeof totalCount === 'number' && (pagination.page === 1 || totalCount > 0)) {
      count.value = totalCount;
    }
    curMail.value = null;
    if (!isMobile.value && !mailListView.value && data.value.length > 0) {
      curMail.value = data.value[0];
    }
    return true
  } catch (error) {
    if (requestedPage !== pagination) return false
    message.error(error.message || "error");
    console.error(error);
    if (page.value === pagination.page && pageSize.value === pagination.pageSize) {
      page.value = loadedPage.page
      pageSize.value = loadedPage.pageSize
    }
  } finally {
    if (requestedPage === pagination) {
      requestedPage = null
      loading.value = false
    }
  }
};

const backFirstPageAndRefresh = async () => {
  page.value = 1;
  await refresh();
}

const onInboxCleared = async () => {
  multiActionMode.value = false;
  curMail.value = null;
  rawData.value = [];
  count.value = 0;
  hasMore.value = false;
  await backFirstPageAndRefresh();
}

const clickRow = (row) => {
  if (multiActionMode.value) {
    row.checked = !row.checked;
    curMail.value = row;
    return;
  }
  if (mailListView.value && curMail.value?.id === row.id) {
    curMail.value = null;
    return;
  }
  openMail(row);
};


const mailItemClass = (row) => {
  return curMail.value && row.id == curMail.value.id ? (isDark.value ? 'overlay overlay-dark-backgroud' : 'overlay overlay-light-backgroud') : '';
};

const deleteMail = async () => {
  try {
    await props.deleteMail(curMail.value.id);
    message.success(t("success"));
    curMail.value = null;
    await refresh();
  } catch (error) {
    message.error(error.message || "error");
  }
};

const replyMail = async () => {
  Object.assign(sendMailModel.value, buildReplyModel(curMail.value, t('reply')));
  indexTab.value = 'sendmail';
};

const forwardMail = async () => {
  Object.assign(sendMailModel.value, buildForwardModel(curMail.value, t('forwardMail')));
  indexTab.value = 'sendmail';
};

const { splitSize, splitMin, splitMax, onSplitUpdate } = useMailboxSplit(mailboxSplitSize);

const saveToS3Proxy = async (filename, blob) => {
  await props.saveToS3(curMail.value.id, filename, blob);
}

const multiActionModeClick = (enableMulti) => {
  if (enableMulti) {
    data.value.forEach((item) => {
      item.checked = false;
    });
    multiActionMode.value = true;
  } else {
    multiActionMode.value = false;
    data.value.forEach((item) => {
      item.checked = false;
    });
  }
}

const multiActionSelectAll = (checked) => {
  data.value.forEach((item) => {
    item.checked = checked;
  });
}

const multiActionDeleteMail = async () => {
  const deletedIds = new Set()
  try {
    loading.value = true;
    const selectedMails = data.value.filter((item) => item.checked);
    if (selectedMails.length === 0) {
      message.error(t('pleaseSelectMail'));
      return;
    }
    multiActionDeleteProgress.value = {
      percentage: 0,
      tip: `0/${selectedMails.length}`
    };
    for (const [index, mail] of selectedMails.entries()) {
      await props.deleteMail(mail.id);
      deletedIds.add(mail.id)
      multiActionDeleteProgress.value = {
        percentage: Math.floor((index + 1) / selectedMails.length * 100),
        tip: `${index + 1}/${selectedMails.length}`
      };
    }
    showMultiActionDelete.value = true;
    message.success(t("success"));
    await refresh();
  } catch (error) {
    rawData.value = rawData.value.filter(mail => !deletedIds.has(mail.id))
    count.value = Math.max(0, count.value - deletedIds.size)
    if (deletedIds.has(curMail.value?.id)) curMail.value = null
    message.error(error.message || "error");
    if (hasMore.value && deletedIds.size > 0) await refresh()
  } finally {
    loading.value = false;
  }
}

const multiActionDownload = async () => {
  try {
    loading.value = true;
    const selectedMails = data.value.filter((item) => item.checked);
    if (selectedMails.length === 0) {
      message.error(t('pleaseSelectMail'));
      return;
    }
    const JSZipModlue = await import('jszip');
    const JSZip = JSZipModlue.default;
    const zip = new JSZip();
    for (const mail of selectedMails) {
      zip.file(`${mail.id}.eml`, mail.raw);
    }
    multiActionDownloadZip.value = {
      url: URL.createObjectURL(await zip.generateAsync({ type: "blob" })),
      filename: `mails-${new Date().toISOString().replace(/:/g, '-')}.zip`
    }
    showMultiActionDownload.value = true;
  } catch (error) {
    message.error(error.message || "error");
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  await refresh();
});

onBeforeUnmount(() => {
  clearInterval(timer.value)
  if (requestedPage) {
    requestedPage = null
    loading.value = false
  }
})
</script>

<template>
  <div class="mailbox-root" :style="themeStyle">
    <div v-if="!isMobile" class="left">
      <div class="mail-toolbar">
        <n-flex v-if="multiActionMode" align="center" :size="8" class="mail-toolbar__group">
          <n-button @click="multiActionModeClick(false)" tertiary round size="small">
            {{ t('cancelMultiAction') }}
          </n-button>
          <n-button @click="multiActionSelectAll(true)" tertiary round size="small">
            {{ t('selectAll') }}
          </n-button>
          <n-button @click="multiActionSelectAll(false)" tertiary round size="small">
            {{ t('unselectAll') }}
          </n-button>
          <n-popconfirm v-if="enableUserDeleteEmail" @positive-click="multiActionDeleteMail">
            <template #trigger>
              <n-button tertiary type="error" round size="small">{{ t('delete') }}</n-button>
            </template>
            {{ t('deleteMailTip') }}
          </n-popconfirm>
          <n-button @click="multiActionDownload" tertiary type="info" round size="small">
            <template #icon>
              <n-icon :component="CloudDownloadRound" />
            </template>
            {{ t('downloadMail') }}
          </n-button>
        </n-flex>
        <template v-else>
          <div class="mail-toolbar__group">
            <n-button @click="multiActionModeClick(true)" type="primary" secondary round size="small">
              {{ t('multiAction') }}
            </n-button>
            <InboxPagination v-if="hasMore !== undefined" v-model:page="page" v-model:page-size="pageSize" :has-more="hasMore" :disabled="loading" />
            <n-pagination v-else v-model:page="page" v-model:page-size="pageSize" :item-count="count" :page-sizes="[20, 50, 100]"
              show-size-picker size="small" />
          </div>
          <div class="mail-toolbar__group mail-toolbar__group--end">
            <button type="button" class="mail-auto-refresh" :class="{ 'is-active': autoRefresh }"
              role="switch" :aria-checked="autoRefresh" :aria-label="t('autoRefresh')"
              @click="autoRefresh = !autoRefresh">
              <span class="mail-auto-refresh__track" aria-hidden="true">
                <span class="mail-auto-refresh__thumb" />
              </span>
              <span>{{ autoRefresh ? t('refreshAfter', { msg: autoRefreshInterval }) : t('autoRefresh') }}</span>
            </button>
            <ClearInboxButton size="small" @cleared="onInboxCleared" />
            <n-button @click="backFirstPageAndRefresh" type="primary" secondary round size="small">
              <template #icon>
                <n-icon :component="RefreshRound" />
              </template>
              {{ t('refresh') }}
            </n-button>
            <n-input v-if="showFilterInput" v-model:value="localFilterKeyword"
              :placeholder="t('keywordQueryTip')" size="small" clearable class="mail-filter-input">
              <template #prefix>
                <n-icon :component="SearchRound" />
              </template>
            </n-input>
          </div>
        </template>
      </div>
      <n-split class="left" direction="horizontal" :max="splitMax" :min="splitMin" :resize-trigger-size="8"
        :size="splitSize" :on-update:size="onSplitUpdate" v-if="!mailListView || curMail">
        <template #resize-trigger>
          <div class="split-handle">
            <div class="split-handle__grip" />
          </div>
        </template>
        <template #1>
          <div class="mail-list-scroll mail-list-compact">
            <n-list hoverable clickable>
              <n-list-item v-for="row in data" v-bind:key="row.id" @click="() => clickRow(row)"
                :class="[mailItemClass(row), { 'mail-list-unread': enableMailReadStatus && row.is_unread === 1 }]">
                <template #prefix v-if="multiActionMode">
                  <n-checkbox v-model:checked="row.checked" @click.stop />
                </template>
                <MailSummary :mail="row" :showEMailTo="showEMailTo" :enableMailReadStatus="enableMailReadStatus"
                  :previewLineClamp="mailListPreviewLineClampValue" />
              </n-list-item>
            </n-list>
          </div>
        </template>
        <template #2>
          <div v-if="curMail" style="margin: 8px;">
            <n-flex justify="space-between" align="center">
              <n-space :wrap="false" align="center">
                <n-button v-if="mailListView" @click="curMail = null" text size="small">
                  <template #icon>
                    <n-icon>
                      <ArrowBackIosNewFilled />
                    </n-icon>
                  </template>
                  {{ t('backToList') }}
                </n-button>
                <n-button @click="prevMail" :disabled="!canGoPrevMail" text size="small">
                  <template #icon>
                    <n-icon>
                      <ArrowBackIosNewFilled />
                    </n-icon>
                  </template>
                  {{ t('prevMail') }}
                </n-button>
              </n-space>
              <n-button @click="nextMail" :disabled="!canGoNextMail" text size="small" icon-placement="right">
                <template #icon>
                  <n-icon>
                    <ArrowForwardIosFilled />
                  </n-icon>
                </template>
                {{ t('nextMail') }}
              </n-button>
            </n-flex>
          </div>
          <n-card :bordered="false" v-if="curMail" class="mail-item" :title="mailTranslation?.subject ?? curMail.subject"
            style="overflow: auto; max-height: 100vh;">
            <MailContentRenderer v-model:translation="mailTranslation" :mail="curMail" :showEMailTo="showEMailTo"
              :enableUserDeleteEmail="enableUserDeleteEmail" :showReply="showReply" :showSaveS3="showSaveS3"
              :enableMailReadStatus="enableMailReadStatus" :onUpdateMailReadStatus="toggleCurrentMailUnread"
              :enableMailProcessing="enableMailProcessing"
              :onDelete="deleteMail" :onReply="replyMail" :onForward="forwardMail" :onSaveToS3="saveToS3Proxy" />
          </n-card>
          <div v-else class="mail-empty">
            <div class="mail-empty__icon">
              <n-icon :component="InboxRound" :size="52" />
            </div>
            <h3 class="mail-empty__title">
              {{ page === 1 && !rawData.length ? t('emptyInbox') : t('pleaseSelectMail') }}
            </h3>
            <p v-if="page === 1 && !rawData.length" class="mail-empty__hint">
              {{ t('emptyInboxTip') }}
            </p>
          </div>
        </template>
      </n-split>
      <div v-else class="mail-list-scroll mail-list-compact">
        <n-list hoverable clickable>
          <n-list-item v-for="row in data" v-bind:key="row.id" @click="() => clickRow(row)"
            :class="[mailItemClass(row), { 'mail-list-unread': enableMailReadStatus && row.is_unread === 1 }]">
            <template #prefix v-if="multiActionMode">
              <n-checkbox v-model:checked="row.checked" @click.stop />
            </template>
            <MailSummary :mail="row" :showEMailTo="showEMailTo" :enableMailReadStatus="enableMailReadStatus"
              :previewLineClamp="mailListPreviewLineClampValue" />
          </n-list-item>
        </n-list>
      </div>
    </div>
    <div class="left" v-else>
      <div class="mail-toolbar mail-toolbar--mobile">
        <div class="mail-toolbar__group">
          <InboxPagination v-if="hasMore !== undefined" v-model:page="page" v-model:page-size="pageSize" :has-more="hasMore" :disabled="loading" compact />
          <n-pagination v-else v-model:page="page" v-model:page-size="pageSize" :item-count="count" simple size="small" />
        </div>
        <div class="mail-toolbar__group mail-toolbar__group--end">
          <button type="button" class="mail-auto-refresh" :class="{ 'is-active': autoRefresh }"
            role="switch" :aria-checked="autoRefresh" :aria-label="t('autoRefresh')"
            @click="autoRefresh = !autoRefresh">
            <span class="mail-auto-refresh__track" aria-hidden="true">
              <span class="mail-auto-refresh__thumb" />
            </span>
            <span>{{ autoRefresh ? t('refreshAfter', { msg: autoRefreshInterval }) : t('autoRefresh') }}</span>
          </button>
          <ClearInboxButton size="small" @cleared="onInboxCleared" />
          <n-button @click="backFirstPageAndRefresh" type="primary" secondary round size="small">
            <template #icon>
              <n-icon :component="RefreshRound" />
            </template>
            {{ t('refresh') }}
          </n-button>
        </div>
      </div>
      <div v-if="showFilterInput" class="mail-filter-row">
        <n-input v-model:value="localFilterKeyword"
          :placeholder="t('keywordQueryTip')" size="small" clearable class="mail-filter-input">
          <template #prefix>
            <n-icon :component="SearchRound" />
          </template>
        </n-input>
      </div>
      <div class="mail-list-scroll mail-list-compact">
        <n-list hoverable clickable>
          <n-list-item v-for="row in data" v-bind:key="row.id" @click="() => clickRow(row)"
            :class="{ 'mail-list-unread': enableMailReadStatus && row.is_unread === 1 }">
            <MailSummary :mail="row" :showEMailTo="showEMailTo" :enableMailReadStatus="enableMailReadStatus"
              :previewLineClamp="mailListPreviewLineClampValue" />
          </n-list-item>
        </n-list>
      </div>
      <n-drawer v-model:show="curMail" width="100%" placement="bottom" :trap-focus="false" :block-scroll="false"
        style="height: 80vh;">
        <n-drawer-content :title="mailTranslation?.subject ?? curMail?.subject ?? ''" closable>
          <div class="mail-mobile-reader">
            <MailContentRenderer v-model:translation="mailTranslation" :mail="curMail" :showEMailTo="showEMailTo"
              :enableUserDeleteEmail="enableUserDeleteEmail" :showReply="showReply" :showSaveS3="showSaveS3"
              :enableMailReadStatus="enableMailReadStatus" :onUpdateMailReadStatus="toggleCurrentMailUnread"
              :enableMailProcessing="enableMailProcessing"
              :onDelete="deleteMail" :onReply="replyMail" :onForward="forwardMail"
              :onSaveToS3="saveToS3Proxy" />
          </div>
        </n-drawer-content>
      </n-drawer>
    </div>
    <n-modal v-model:show="showMultiActionDownload" preset="dialog" :title="t('downloadMail')">
      <n-tag type="info">
        {{ multiActionDownloadZip.filename }}
      </n-tag>
      <n-button tag="a" target="_blank" tertiary type="info" size="small" :download="multiActionDownloadZip.filename"
        :href="multiActionDownloadZip.url">
        <n-icon :component="CloudDownloadRound" />
        {{ t('downloadMail') + " zip" }}
      </n-button>
    </n-modal>
    <n-modal v-model:show="showMultiActionDelete" preset="dialog" :title="t('delete') + t('success')"
      negative-text="OK">
      <n-space justify="center">
        <n-progress type="circle" status="error" :percentage="multiActionDeleteProgress.percentage">
          <span style="text-align: center">
            {{ multiActionDeleteProgress.tip }}
          </span>
        </n-progress>
      </n-space>
    </n-modal>
  </div>
</template>

<style scoped>
.left {
  text-align: start;
}

.center {
  text-align: center;
}

.overlay {
  width: 100%;
  height: 100%;
  z-index: 1000;
}

.mail-list-compact :deep(.n-list-item.overlay-dark-backgroud) {
  background-color: rgba(255, 255, 255, 0.1);
}

.mail-list-compact :deep(.n-list-item.overlay-light-backgroud) {
  background-color: rgba(0, 0, 0, 0.1);
}

.mail-item {
  height: 100%;
}

:deep(.mail-item .n-card-header__main) {
  overflow-wrap: anywhere;
}

.mail-mobile-reader {
  min-width: 0;
}

.mail-list-scroll {
  overflow-y: auto;
  overflow-x: hidden;
  min-height: 60vh;
  max-height: 100vh;
}

.mail-list-compact :deep(.n-list-item) {
  height: auto;
  padding: 12px 14px;
}

.mail-list-compact :deep(.n-list-item:not(.overlay):hover) {
  background-color: v-bind("isDark ? 'rgba(255, 255, 255, 0.04)' : themeVars.hoverColor");
}

.mail-list-scroll :deep(.n-list-item__main) {
  min-width: 0;
}

pre {
  white-space: pre-wrap;
  word-wrap: break-word;
}

.split-handle {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.split-handle__grip {
  width: 4px;
  height: 32px;
  border-radius: 2px;
  background-color: var(--n-resize-trigger-color);
  transition: background-color 0.2s;
}

.split-handle:hover .split-handle__grip {
  background-color: var(--n-resize-trigger-color-hover);
}

.mailbox-root {
  width: 100%;
}

.mail-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
  padding: 10px 12px;
  border: 1px solid var(--home-divider, #efeff5);
  border-radius: 14px;
  background: var(--home-action, #fafafc);
}

.mail-toolbar--mobile {
  align-items: stretch;
}

.mail-toolbar__group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.mail-toolbar__group--end {
  margin-inline-start: auto;
}

.mail-auto-refresh {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--home-border, #e0e0e6);
  border-radius: 999px;
  background: var(--home-card, #ffffff);
  color: var(--home-text-2, #333639);
  font: inherit;
  font-size: 12px;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition: border-color 0.18s ease, background-color 0.18s ease, color 0.18s ease;
}

.mail-auto-refresh:hover {
  border-color: color-mix(in srgb, var(--home-primary, #18a058) 45%, var(--home-border, #e0e0e6));
}

.mail-auto-refresh.is-active {
  border-color: color-mix(in srgb, var(--home-primary, #18a058) 38%, transparent);
  background: color-mix(in srgb, var(--home-primary, #18a058) 10%, transparent);
  color: var(--home-primary, #18a058);
}

.mail-auto-refresh__track {
  position: relative;
  flex: none;
  width: 30px;
  height: 18px;
  border-radius: 999px;
  background: var(--home-border, #e0e0e6);
  transition: background-color 0.18s ease;
}

.mail-auto-refresh__thumb {
  position: absolute;
  top: 2px;
  inset-inline-start: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--home-card, #ffffff);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.18);
  transition: inset-inline-start 0.18s ease;
}

.mail-auto-refresh.is-active .mail-auto-refresh__track {
  background: var(--home-primary, #18a058);
}

.mail-auto-refresh.is-active .mail-auto-refresh__thumb {
  inset-inline-start: 14px;
}

.mail-filter-input {
  width: 220px;
}

.mail-filter-row {
  margin-bottom: 10px;
}

.mail-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 360px;
  padding: 48px 20px;
  border: 1px dashed var(--home-border, #e0e0e6);
  border-radius: 16px;
  background: color-mix(in srgb, var(--home-primary, #18a058) 3%, transparent);
  text-align: center;
}

.mail-empty__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 88px;
  height: 88px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--home-primary, #18a058) 10%, transparent);
  color: var(--home-primary, #18a058);
}

.mail-empty__title {
  margin: 0;
  color: var(--home-text, #1f2225);
  font-size: 16px;
  font-weight: 700;
}

.mail-empty__hint {
  margin: 0;
  color: var(--home-text-3, #767c82);
  font-size: 13px;
  line-height: 1.5;
}

.mail-item.n-card {
  border: 1px solid var(--home-divider, #efeff5);
  border-radius: 16px;
  background: var(--home-card, #ffffff);
  box-shadow: none;
}

.mail-list-compact :deep(.n-list-item) {
  transition: background-color 0.15s ease;
}

@media (max-width: 640px) {
  .mail-toolbar {
    padding: 8px 10px;
  }

  .mail-toolbar__group--end {
    margin-inline-start: 0;
  }

  .mail-filter-input {
    width: 100%;
  }

  .mail-empty {
    min-height: 260px;
    padding: 32px 16px;
  }
}
</style>
