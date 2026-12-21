<script setup>
import { defineAsyncComponent, onMounted, watch } from 'vue'
import { useScopedI18n } from '@/i18n/app'
import { useRoute } from 'vue-router'

import { useGlobalState } from '../store'
import { api } from '../api'
import { useIsMobile } from '../utils/composables'
import { useHomeThemeStyle } from '../utils/home-theme'
import { FullscreenExitOutlined } from '@vicons/material'

import AddressBar from './index/AddressBar.vue';
import MailBox from '../components/MailBox.vue';
import SendBox from '../components/SendBox.vue';
import AutoReply from './index/AutoReply.vue';
import AccountSettings from './index/AccountSettings.vue';
import Appearance from './common/Appearance.vue';
import Webhook from './index/Webhook.vue';
import Attachment from './index/Attachment.vue';
import About from './common/About.vue';
import SimpleIndex from './index/SimpleIndex.vue';

const { loading, settings, openSettings, indexTab, globalTabplacement, useSimpleIndex, inboxShowTotal } = useGlobalState()
const message = useMessage()
const route = useRoute()
const isMobile = useIsMobile()
const homeThemeStyle = useHomeThemeStyle()

const SendMail = defineAsyncComponent(() => {
  loading.value = true;
  return import('./index/SendMail.vue')
    .finally(() => loading.value = false);
});

const { t } = useScopedI18n('views.Index')

const fetchMailData = async (limit, offset) => {
  if (mailIdQuery.value > 0) {
    const singleMail = await api.fetch(`/api/mail/${mailIdQuery.value}`);
    if (singleMail) return { results: [singleMail], count: 1 };
    return { results: [], count: 0 };
  }
  const pagination = inboxShowTotal.value ? '' : '&pagination=simple';
  return await api.fetch(`/api/mails?limit=${limit}&offset=${offset}${pagination}`);
};

const deleteMail = async (curMailId) => {
  await api.fetch(`/api/mails/${curMailId}`, { method: 'DELETE' });
};

const updateMailReadStatus = async (id, isUnread) => {
  await api.fetch(`/api/mails/${id}/read`, {
    method: 'PATCH',
    body: JSON.stringify({ isUnread }),
    showLoading: false
  })
}

const deleteSenboxMail = async (curMailId) => {
  await api.fetch(`/api/sendbox/${curMailId}`, { method: 'DELETE' });
};

const fetchSenboxData = async (limit, offset) => {
  return await api.fetch(`/api/sendbox?limit=${limit}&offset=${offset}`);
};

const saveToS3 = async (mail_id, filename, blob) => {
  try {
    const { url } = await api.fetch(`/api/attachment/put_url`, {
      method: 'POST',
      body: JSON.stringify({ key: `${mail_id}/${filename}` })
    });
    // upload to s3 by formdata
    const formData = new FormData();
    formData.append(filename, blob);
    await fetch(url, {
      method: 'PUT',
      body: formData
    });
    message.success(t('saveToS3Success'));
  } catch (error) {
    console.error(error);
    message.error(error.message || "save to s3 error");
  }
}

const mailBoxKey = ref("")
const mailIdQuery = ref("")
const showMailIdQuery = ref(false)

const queryMail = () => {
  mailBoxKey.value = Date.now();
}

watch(route, () => {
  if (!route.query.mail_id) {
    showMailIdQuery.value = false;
    mailIdQuery.value = "";
    queryMail();
  }
})

onMounted(() => {
  if (route.query.mail_id) {
    showMailIdQuery.value = true;
    mailIdQuery.value = route.query.mail_id;
    queryMail();
  }
})
</script>

<template>
  <div class="home-page" :style="homeThemeStyle">
    <div v-if="useSimpleIndex" class="home-simple">
      <SimpleIndex :key="Number(inboxShowTotal)" />
    </div>
    <div v-else class="home-main">
      <AddressBar />
      <div v-if="settings.address" class="home-panel">
        <n-tabs type="card" v-model:value="indexTab" :placement="globalTabplacement" class="home-tabs">
          <template #prefix v-if="!isMobile">
            <n-button @click="useSimpleIndex = true" tertiary size="small" round class="home-simple-btn">
              <template #icon>
                <n-icon>
                  <FullscreenExitOutlined />
                </n-icon>
              </template>
              {{ t('enterSimpleMode') }}
            </n-button>
          </template>
          <n-tab-pane name="mailbox" :tab="t('inbox')">
            <div v-if="showMailIdQuery" style="margin-bottom: 10px;">
              <n-input-group>
                <n-input v-model:value="mailIdQuery" />
                <n-button @click="queryMail" type="primary" tertiary>
                  {{ t('query') }}
                </n-button>
              </n-input-group>
            </div>
            <MailBox :key="`${mailBoxKey}:${inboxShowTotal}`" :showEMailTo="false" :showReply="openSettings.enableSendMail" :showSaveS3="openSettings.isS3Enabled"
              :saveToS3="saveToS3" :enableUserDeleteEmail="openSettings.enableUserDeleteEmail"
              :fetchMailData="fetchMailData" :deleteMail="deleteMail" :showFilterInput="true"
              :enableMailReadStatus="openSettings.enableMailReadStatus" :updateMailReadStatus="updateMailReadStatus"
              :enableMailProcessing="settings.enableMailProcessing || settings.enableCustomMailProcessing" />
          </n-tab-pane>
          <n-tab-pane v-if="openSettings.enableSendMail" name="sendbox" :tab="t('sendbox')">
            <SendBox :fetchMailData="fetchSenboxData" :enableUserDeleteEmail="openSettings.enableUserDeleteEmail"
              :deleteMail="deleteSenboxMail" />
          </n-tab-pane>
          <n-tab-pane v-if="openSettings.enableSendMail" name="sendmail" :tab="t('sendmail')">
            <SendMail />
          </n-tab-pane>
          <n-tab-pane name="accountSettings" :tab="t('mailboxSettings')">
            <AccountSettings />
          </n-tab-pane>
          <n-tab-pane name="appearance" :tab="t('appearance')">
            <Appearance :showUseSimpleIndex="true" />
          </n-tab-pane>
          <n-tab-pane v-if="openSettings.enableAutoReply" name="auto_reply" :tab="t('auto_reply')">
            <AutoReply />
          </n-tab-pane>
          <n-tab-pane v-if="openSettings.enableWebhook" name="webhook" :tab="t('webhookSettings')">
            <Webhook />
          </n-tab-pane>
          <n-tab-pane v-if="openSettings.isS3Enabled" name="s3_attachment" :tab="t('s3Attachment')">
            <Attachment />
          </n-tab-pane>
          <n-tab-pane v-if="openSettings.enableIndexAbout" name="about" :tab="t('about')">
            <About />
          </n-tab-pane>
        </n-tabs>
      </div>
    </div>
  </div>
</template>

<style scoped>
.home-page {
  width: 100%;
  max-width: 1320px;
  margin: 0 auto;
  padding: 8px 16px 24px;
}

.home-main {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.home-panel {
  padding: 14px 16px 18px;
  border-radius: 20px;
  border: 1px solid var(--home-border, #e0e0e6);
  background: var(--home-card, #ffffff);
  box-shadow: var(--home-shadow, 0 1px 2px rgba(0, 0, 0, 0.08));
  text-align: start;
}

.home-simple-btn {
  margin-inline-end: 8px;
}

.home-tabs :deep(.n-tabs-nav),
.home-tabs :deep(.n-tabs-nav--card-type) {
  margin-bottom: 14px;
  border-bottom: none;
  background: transparent;
}

.home-tabs :deep(.n-tabs-nav-scroll-content) {
  gap: 6px;
}

.home-tabs :deep(.n-tabs-tab) {
  margin: 0;
  padding: 7px 14px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: var(--home-text-2, #333639);
  font-weight: 500;
  transition: background-color 0.18s ease, color 0.18s ease, border-color 0.18s ease;
}

.home-tabs :deep(.n-tabs-tab:hover) {
  background: var(--home-hover, #f3f3f5);
}

.home-tabs :deep(.n-tabs-tab.n-tabs-tab--active) {
  color: var(--home-primary, #18a058);
  background: color-mix(in srgb, var(--home-primary, #18a058) 11%, transparent);
  border-color: color-mix(in srgb, var(--home-primary, #18a058) 22%, transparent);
}

.home-tabs :deep(.n-tabs-bar) {
  display: none;
}

.home-tabs :deep(.n-tab-pane) {
  padding-top: 0;
}

@media (max-width: 640px) {
  .home-page {
    padding: 8px 10px 20px;
  }

  .home-panel {
    padding: 12px;
    border-radius: 16px;
  }

  .home-tabs :deep(.n-tabs-tab) {
    padding: 6px 11px;
    font-size: 13px;
  }
}
</style>
