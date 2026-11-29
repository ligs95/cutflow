<template>
  <section class="panel">
    <header class="panel__header">
      <h1 class="panel__title">CutFlow</h1>
      <p class="panel__desc">选择一个工作目录，抠图结果会保存在同级的「目录名_result」文件夹。</p>
    </header>

    <div class="actions">
      <n-button type="primary" size="large" :loading="isPicking" @click="emit('pick')">
        {{ isPicking ? '正在打开…' : folder ? '重新选择' : '选择文件夹' }}
      </n-button>
      <n-button v-if="folder" size="large" :disabled="isPicking" @click="emit('clear')">
        清除
      </n-button>
    </div>

    <n-input class="folder" :value="folder" placeholder="尚未选择文件夹" readonly size="large">
      <template #prefix>
        <svg class="folder__icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M3.5 7.5a2 2 0 0 1 2-2h3.2c.5 0 1 .2 1.4.6l1 1c.4.4.9.6 1.4.6h5.5a2 2 0 0 1 2 2v6.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7.5Z"
            stroke="currentColor"
            stroke-width="1.4"
            stroke-linejoin="round"
          />
        </svg>
      </template>
    </n-input>

    <RecentFolderList
      v-if="recentFolders.length > 0"
      :folders="recentFolders"
      :active-folder="folder"
      :busy="isPicking || Boolean(checkingPath)"
      @select="emit('selectRecent', $event)"
      @remove="emit('removeRecent', $event)"
      @clear="emit('clearRecent')"
    />

    <n-alert v-if="errorMsg" class="picker__error" type="error" :bordered="false">
      {{ errorMsg }}
    </n-alert>
  </section>
</template>

<script setup lang="ts">
import { NAlert, NButton, NInput } from 'naive-ui'
import RecentFolderList from './RecentFolderList.vue'

interface Props {
  folder: string
  recentFolders: string[]
  isPicking: boolean
  /** 正在校验的历史路径（空字符串表示空闲） */
  checkingPath: string
  errorMsg: string
}

defineProps<Props>()

const emit = defineEmits<{
  pick: []
  clear: []
  selectRecent: [path: string]
  removeRecent: [path: string]
  clearRecent: []
}>()
</script>

<style scoped>
.panel {
  width: min(640px, 100%);
  padding: 36px;
  border: 1px solid var(--surface-border);
  border-radius: 18px;
  background: var(--surface);
  box-shadow: var(--shadow);
  backdrop-filter: blur(12px);
}

.panel__header {
  margin-bottom: 24px;
}

.panel__title {
  margin: 0 0 8px;
  font-size: 28px;
  font-weight: 700;
  letter-spacing: 0.2px;
}

.panel__desc {
  margin: 0;
  font-size: 14px;
  line-height: 1.6;
  color: var(--text-muted);
}

.actions {
  display: flex;
  gap: 10px;
}

.folder {
  margin-top: 20px;
}

.folder__icon {
  width: 18px;
  height: 18px;
  color: var(--accent);
}

/* 路径用等宽字体，便于快速分辨层级 */
.folder :deep(.n-input__input-el),
.folder :deep(.n-input__placeholder) {
  font-family: ui-monospace, SFMono-Regular, Consolas, 'Courier New', monospace;
  font-size: 13px;
  user-select: text;
}

.picker__error {
  margin-top: 16px;
}
</style>
