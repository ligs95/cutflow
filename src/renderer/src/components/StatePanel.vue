<template>
  <div class="state">
    <slot />
  </div>
</template>

<script setup lang="ts">
/** 图片列表的占位容器：内容由调用方决定（加载 / 空目录 / 错误） */
defineSlots<{
  default: () => unknown
}>()
</script>

<style scoped>
.state {
  display: flex;
  flex-direction: column;
  gap: 12px;
  align-items: center;
  justify-content: center;
  min-height: 280px;
  padding: 24px;
  border: 1px dashed var(--surface-border);
  border-radius: 16px;
  background: var(--folder-bg);
  color: var(--text-muted);
}
</style>
