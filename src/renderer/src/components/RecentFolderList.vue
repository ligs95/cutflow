<template>
  <section class="recent">
    <div class="recent__header">
      <n-text depth="3" class="recent__title">最近使用</n-text>
      <n-button text size="tiny" class="recent__clear" @click="emit('clear')">清空记录</n-button>
    </div>

    <n-list
      hoverable
      clickable
      :show-divider="false"
      class="recent__list"
      :class="{ 'recent__list--busy': busy }"
    >
      <n-list-item
        v-for="item in folders"
        :key="item"
        class="recent__item"
        :class="{ 'recent__item--active': item === activeFolder }"
        @click="emit('select', item)"
      >
        <template #prefix>
          <span class="recent__dot" />
        </template>

        <span class="recent__path" :title="item">{{ item }}</span>

        <template #suffix>
          <n-button
            text
            size="tiny"
            class="recent__remove"
            :disabled="busy"
            :aria-label="`从最近使用中移除 ${item}`"
            @click.stop="emit('remove', item)"
          >
            移除
          </n-button>
        </template>
      </n-list-item>
    </n-list>
  </section>
</template>

<script setup lang="ts">
import { NButton, NList, NListItem, NText } from 'naive-ui'

interface Props {
  folders: string[]
  /** 与当前工作目录一致的条目会高亮 */
  activeFolder: string
  /** 校验/选择进行中时禁用交互 */
  busy: boolean
}

defineProps<Props>()

const emit = defineEmits<{
  select: [path: string]
  remove: [path: string]
  clear: []
}>()
</script>

<style scoped>
.recent {
  margin-top: 24px;
  padding-top: 18px;
  border-top: 1px solid var(--surface-border);
}

.recent__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.recent__title {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.4px;
}

/* n-button 把主题变量内联在根元素上，必须用 !important 才能覆盖 */
.recent__clear {
  --n-text-color: var(--text-muted) !important;
  --n-text-color-hover: var(--accent) !important;
  --n-text-color-pressed: var(--accent) !important;
  --n-text-color-focus: var(--accent) !important;
  --n-font-weight: 400 !important;
}

.recent__list {
  background: transparent;
}

.recent__list--busy {
  pointer-events: none;
  opacity: 0.6;
}

/* 列表行保持紧凑，贴合工具类应用的信息密度 */
.recent__list :deep(.n-list-item) {
  padding: 6px 8px;
  border-radius: 10px;
}

.recent__list :deep(.n-list-item__main) {
  min-width: 0;
}

.recent__dot {
  display: block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: transparent;
}

/* 移除按钮默认低调，悬停才变红，避免列表被红色文案占满 */
.recent__remove {
  --n-text-color: var(--text-muted) !important;
  --n-text-color-hover: #e5484d !important;
  --n-text-color-pressed: #e5484d !important;
  --n-text-color-focus: #e5484d !important;
  --n-font-weight: 400 !important;
  opacity: 0.6;
}

.recent__remove:hover {
  opacity: 1;
}

.recent__item--active .recent__dot {
  background: var(--accent);
}

.recent__item--active .recent__path {
  color: var(--text);
  font-weight: 600;
}

.recent__path {
  display: block;
  overflow: hidden;
  font-family: ui-monospace, SFMono-Regular, Consolas, 'Courier New', monospace;
  font-size: 12.5px;
  color: var(--text-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
