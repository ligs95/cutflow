<template>
  <n-config-provider :theme="theme" :theme-overrides="themeOverrides">
    <n-message-provider>
      <App />
    </n-message-provider>
  </n-config-provider>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { NConfigProvider, NMessageProvider, darkTheme, useOsTheme } from 'naive-ui'
import App from './App.vue'
import { createThemeOverrides } from './theme'

// 跟随系统深浅色：不引入 n-global-style，页面背景仍由项目自身的 CSS 变量控制
const osTheme = useOsTheme()
const isDark = computed(() => osTheme.value === 'dark')
const theme = computed(() => (isDark.value ? darkTheme : null))
const themeOverrides = computed(() => createThemeOverrides(isDark.value))
</script>
