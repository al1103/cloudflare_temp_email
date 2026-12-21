import { computed } from 'vue'
import { useThemeVars } from 'naive-ui'

/**
 * Expose the active Naive UI theme as CSS custom properties so custom
 * homepage styles follow light/dark mode and user theme overrides instead of
 * relying on Naive UI component-scoped variables that are undefined on plain
 * elements.
 */
export const useHomeThemeStyle = () => {
    const themeVars = useThemeVars()
    return computed(() => {
        const vars = themeVars.value || {}
        return {
            '--home-primary': vars.primaryColor || '#18a058',
            '--home-primary-hover': vars.primaryColorHover || '#36ad6a',
            '--home-primary-pressed': vars.primaryColorPressed || '#0c7a43',
            '--home-primary-suppl': vars.primaryColorSuppl || '#36ad6a',
            '--home-info': vars.infoColor || '#2080f0',
            '--home-success': vars.successColor || '#18a058',
            '--home-warning': vars.warningColor || '#f0a020',
            '--home-error': vars.errorColor || '#d03050',
            '--home-bg': vars.bodyColor || '#ffffff',
            '--home-card': vars.cardColor || '#ffffff',
            '--home-action': vars.actionColor || '#fafafc',
            '--home-hover': vars.hoverColor || '#f3f3f5',
            '--home-border': vars.borderColor || '#e0e0e6',
            '--home-divider': vars.dividerColor || '#efeff5',
            '--home-text': vars.textColor1 || '#1f2225',
            '--home-text-2': vars.textColor2 || '#333639',
            '--home-text-3': vars.textColor3 || '#767c82',
            '--home-shadow': vars.boxShadow1 || '0 1px 2px rgba(0, 0, 0, 0.08)',
            '--home-shadow-lg': vars.boxShadow2 || '0 6px 16px rgba(0, 0, 0, 0.12)',
            '--home-modal': vars.modalColor || '#ffffff',
        }
    })
}
