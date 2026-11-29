<template>
  <main class="app" :class="{ 'app--full': view === 'library' }">
    <FolderPickerPanel
      v-if="view === 'picker'"
      :folder="folder"
      :recent-folders="recentFolders"
      :is-picking="isPicking"
      :checking-path="checkingPath"
      :error-msg="errorMsg"
      @pick="pickFolder"
      @clear="clearFolder"
      @select-recent="selectRecentFolder"
      @remove-recent="removeRecentFolder"
      @clear-recent="clearRecentFolders"
    />

    <ImageLibrary
      v-else
      :folder="folder"
      :images="images"
      :loading="isLoading"
      :error="loadError"
      @back="backToPicker"
      @reload="reload"
    />
  </main>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import FolderPickerPanel from './components/FolderPickerPanel.vue'
import ImageLibrary from './components/ImageLibrary.vue'
import { useImageLibrary } from './composables/useImageLibrary'
import { useRecentFolders } from './composables/useRecentFolders'
import { toErrorMessage } from './utils/error'

type View = 'picker' | 'library'

const STORAGE_KEY = 'cutflow:work-directory'

// 记住上次选择的目录，重启应用后仍可复用
const folder = ref<string>(localStorage.getItem(STORAGE_KEY) ?? '')
const view = ref<View>('picker')
const isPicking = ref(false)
/** 正在校验的历史路径，期间禁用列表交互，避免并发请求 */
const checkingPath = ref('')
const errorMsg = ref('')

const { recentFolders, addRecentFolder, removeRecentFolder, clearRecentFolders } =
  useRecentFolders()

const { images, isLoading, loadError, load, reload, reset } = useImageLibrary()

function setFolder(path: string): void {
  folder.value = path
  localStorage.setItem(STORAGE_KEY, path)
}

/** 选择/切换目录后进入图片列表并读取内容 */
async function openFolder(path: string): Promise<void> {
  setFolder(path)
  addRecentFolder(path)
  view.value = 'library'
  await load(path)
}

async function pickFolder(): Promise<void> {
  // 防止对话框未关闭时重复触发
  if (isPicking.value) return
  isPicking.value = true
  errorMsg.value = ''

  try {
    if (typeof window.api?.openDirectory !== 'function') {
      throw new Error('preload 未就绪，无法打开系统对话框')
    }

    const selected = await window.api.openDirectory(folder.value || undefined)
    // 用户取消时保持原有选择不变
    if (!selected) return

    await openFolder(selected)
  } catch (error) {
    errorMsg.value = toErrorMessage(error, '选择文件夹失败，请重试')
    console.error('[cutflow] 选择文件夹失败:', error)
  } finally {
    isPicking.value = false
  }
}

/** 点击历史记录直接切换，不再弹对话框 */
async function selectRecentFolder(path: string): Promise<void> {
  if (checkingPath.value) return
  checkingPath.value = path
  errorMsg.value = ''

  try {
    const available = await window.api.isDirectory(path)

    // 路径已失效：从记录中移除，并在必要时同步清空当前选择
    if (!available) {
      removeRecentFolder(path)
      if (folder.value === path) {
        folder.value = ''
        localStorage.removeItem(STORAGE_KEY)
      }
      errorMsg.value = `文件夹不存在或已被移动：${path}`
      return
    }

    await openFolder(path)
  } catch (error) {
    errorMsg.value = toErrorMessage(error, '无法访问该文件夹')
    console.error('[cutflow] 校验文件夹失败:', error)
  } finally {
    checkingPath.value = ''
  }
}

function clearFolder(): void {
  folder.value = ''
  errorMsg.value = ''
  localStorage.removeItem(STORAGE_KEY)
}

function backToPicker(): void {
  view.value = 'picker'
  reset()
}
</script>

<style scoped>
.app {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100%;
  padding: 32px;
}

/* 三栏工作区需要占满视口高度，内部各栏独立滚动 */
.app--full {
  align-items: stretch;
  height: 100vh;
  padding: 20px 28px;
  overflow: hidden;
}
</style>
