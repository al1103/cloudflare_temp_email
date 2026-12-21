<script setup>
import { useScopedI18n } from '@/i18n/app'
import { useGlobalState } from '../store'
import DOMPurify from 'dompurify'
const { openSettings } = useGlobalState()


const { t } = useScopedI18n('views.Footer')

</script>

<template>
    <div class="site-footer">
        <n-divider class="footer-divider" />
        <div class="footer-inner">
            <n-space justify="center" align="center">
                <n-text depth="3">
                    {{ t('copyright') }} © 2023-{{ new Date().getFullYear() }}
                </n-text>
                <n-text depth="3">
                    <div v-html="DOMPurify.sanitize(openSettings.copyright)"></div>
                </n-text>
            </n-space>
        </div>
    </div>
</template>


<style scoped>
.footer-divider {
    margin: 24px auto 0;
    max-width: 1320px;
    padding: 0 16px;
}

.footer-inner {
    text-align: center;
    padding: 18px 16px 24px;
    font-size: 13px;
}
</style>
