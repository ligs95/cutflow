<template>
  <section class="library">
    <n-page-header class="library__header" @back="emit('back')">
      <template #title>{{ folderName }}</template>
      <template #subtitle>
        <span v-if="batchRunning">正在批量抠图 {{ batchDone }}/{{ batchTotal }}</span>
        <span v-else>{{ loading ? '正在读取…' : `${images.length} 张图片` }}</span>
      </template>
      <template #extra>
        <div class="library__actions">
          <n-tooltip trigger="hover">
            <template #trigger>
              <n-select
                v-model:value="modelId"
                class="model-select"
                size="small"
                :options="modelOptions"
                :disabled="loading || batchRunning"
              />
            </template>
            {{ modelHint }}
          </n-tooltip>
          <n-button
            v-if="!batchRunning"
            type="primary"
            :disabled="loading || images.length === 0"
            @click="runAll"
          >
            全部抠图
          </n-button>
          <n-button v-else type="warning" secondary @click="stopBatch">停止批量</n-button>
          <n-button :loading="loading" @click="emit('reload')">刷新</n-button>
        </div>
      </template>
    </n-page-header>

    <div class="library__body">
      <StatePanel v-if="loading">
        <n-spin size="medium" />
        <p class="state__text">正在读取图片…</p>
      </StatePanel>

      <StatePanel v-else-if="error">
        <n-result status="error" title="无法读取该文件夹" :description="error" />
      </StatePanel>

      <StatePanel v-else-if="images.length === 0">
        <n-empty description="这个文件夹里没有图片">
          <template #extra>
            <span class="state__hint">支持 JPG / PNG / GIF / WebP / AVIF / BMP / SVG</span>
          </template>
        </n-empty>
      </StatePanel>

      <div v-else class="studio">
        <!-- 左栏：图片列表 -->
        <aside class="studio__list">
          <n-scrollbar class="studio__scroll">
            <ul class="file-list">
              <li v-for="(image, index) in images" :key="image.path" class="file-row">
                <button
                  class="file"
                  :class="{ 'file--active': index === selectedIndex }"
                  type="button"
                  :title="image.name"
                  @click="selectedIndex = index"
                >
                  <img
                    class="file__thumb"
                    :src="image.url"
                    :alt="image.name"
                    loading="lazy"
                    decoding="async"
                  />
                  <span class="file__name">{{ image.name }}</span>
                </button>

                <!-- 未处理时给出次要入口，处理过后改为状态角标 -->
                <button
                  v-if="phaseOf(image.path) === 'idle'"
                  class="file__run"
                  type="button"
                  :title="`对 ${image.name} 执行抠图`"
                  @click="startCutout(image)"
                >
                  抠图
                </button>
                <span v-else-if="phaseOf(image.path) === 'processing'" class="file__badge">
                  <n-spin :size="12" />
                </span>
                <span v-else-if="phaseOf(image.path) === 'done'" class="file__badge">
                  <i class="dot dot--done" />
                </span>
                <span v-else class="file__badge">
                  <i class="dot dot--failed" />
                </span>
              </li>
            </ul>
          </n-scrollbar>
        </aside>

        <!-- 中栏：原图展示 -->
        <section class="studio__pane">
          <header class="pane__bar">
            <span class="pane__title">原图</span>
            <span v-if="selectedImage" class="pane__name" :title="selectedImage.name">
              {{ selectedImage.name }}
            </span>
          </header>

          <div class="pane__canvas">
            <n-image
              v-if="selectedImage"
              class="pane__image"
              :src="selectedImage.url"
              :alt="selectedImage.name"
              object-fit="contain"
              :img-props="paneImgProps"
            />
          </div>
        </section>

        <!-- 右栏：抠图结果 -->
        <ResultPane
          :image="selectedImage"
          :state="cutoutState"
          :result-folder="resultFolderName"
          @run="startCutout(selectedImage)"
          @cancel="cancelCutout(selectedImage)"
        />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  NButton,
  NEmpty,
  NImage,
  NPageHeader,
  NResult,
  NScrollbar,
  NSelect,
  NSpin,
  NTooltip
} from 'naive-ui'
import type { ImageFile } from '../../../shared/media'
import { DEFAULT_CUTOUT_MODEL } from '../../../shared/cutout'
import type { CutoutModelId, CutoutModelInfo, CutoutPhase } from '../../../shared/cutout'
import { useCutout } from '../composables/useCutout'
import type { CutoutState } from '../composables/useCutout'
import StatePanel from './StatePanel.vue'
import ResultPane from './ResultPane.vue'

interface Props {
  folder: string
  images: ImageFile[]
  loading: boolean
  error: string
}

const props = defineProps<Props>()

const emit = defineEmits<{
  back: []
  reload: []
}>()

/** 当前在中间栏展示的图片下标 */
const selectedIndex = ref(0)

const selectedImage = computed<ImageFile | null>(() => props.images[selectedIndex.value] ?? null)

// 重新读取目录后回到第一张，避免下标越界
watch(
  () => props.images,
  () => {
    selectedIndex.value = 0
  }
)

/** 顶部展示目录名，路径过长时由 CSS 省略 */
const folderName = computed<string>(() => {
  const normalized = props.folder.replace(/[\\/]+$/, '')
  const segments = normalized.split(/[\\/]/)
  return segments[segments.length - 1] || normalized
})

// 中间栏图片按容器等比缩放，不裁切
const paneImgProps = {
  style: 'max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 10px;'
}

const { stateOf, run, cancel } = useCutout()

const IDLE_STATE: CutoutState = { phase: 'idle', result: null, error: '', stage: '' }

/** 模型选择持久化，重启后沿用上次的选择 */
const MODEL_KEY = 'cutflow:cutout-model'
const models = ref<CutoutModelInfo[]>([])
const modelId = ref<CutoutModelId>(
  (localStorage.getItem(MODEL_KEY) as CutoutModelId | null) ?? DEFAULT_CUTOUT_MODEL
)

const modelOptions = computed(() =>
  models.value.map((model) => ({
    label: model.available ? model.label : `${model.label}（未安装）`,
    value: model.id,
    disabled: !model.available
  }))
)

const modelHint = computed<string>(() => {
  const current = models.value.find((model) => model.id === modelId.value)
  return current?.hint ?? '选择抠图模型'
})

// 模型列表由主进程检查文件后给出；选定模型缺失时自动回退到可用项
onMounted(async () => {
  try {
    if (typeof window.api?.listCutoutModels !== 'function') return

    models.value = await window.api.listCutoutModels()
    const current = models.value.find((model) => model.id === modelId.value)
    if (!current?.available) {
      modelId.value = models.value.find((model) => model.available)?.id ?? DEFAULT_CUTOUT_MODEL
    }
  } catch (error) {
    console.error('[cutflow] 读取模型列表失败:', error)
  }
})

watch(modelId, (value) => localStorage.setItem(MODEL_KEY, value))

/** 右栏只渲染当前选中图片自己的状态，切图不打断后台任务 */
const cutoutState = computed<CutoutState>(() => {
  const image = selectedImage.value
  return image ? stateOf(image.path) : IDLE_STATE
})

function phaseOf(path: string): CutoutPhase {
  return stateOf(path).phase
}

function startCutout(image: ImageFile | null): void {
  if (!image || props.loading) return
  void run(image.path, modelId.value)
}

function cancelCutout(image: ImageFile | null): void {
  if (!image) return
  void cancel(image.path)
}

/** 批量任务：逐张串行执行，任一时刻只有一张在推理 */
const batchRunning = ref(false)
const batchTotal = ref(0)
const batchDone = ref(0)
/** 当前正在处理的那张，停止时用于立即取消 */
let batchCurrent: string | null = null

/** 结果目录由主进程按「源目录名_result」生成，这里只用于界面提示 */
const resultFolderName = computed<string>(() => `${folderName.value}_result`)

async function runAll(): Promise<void> {
  if (batchRunning.value || props.loading) return

  // 已完成的不重复处理：需要重做可以选中单张「重新抠图」
  const pending = props.images.filter((image) => stateOf(image.path).phase !== 'done')
  if (pending.length === 0) return

  batchRunning.value = true
  batchTotal.value = pending.length
  batchDone.value = 0

  try {
    for (const image of pending) {
      if (!batchRunning.value) break

      batchCurrent = image.path
      await run(image.path, modelId.value)
      batchCurrent = null
      batchDone.value += 1
    }
  } finally {
    batchRunning.value = false
    batchCurrent = null
  }
}

/** 停止批量：取消当前这张，循环在下一轮检查标记后退出 */
function stopBatch(): void {
  if (!batchRunning.value) return

  batchRunning.value = false
  if (batchCurrent) void cancel(batchCurrent)
}

/** 全局快捷键：Enter 开始 / Esc 取消 */
function onKeydown(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null
  // 输入类元素内的按键交给控件自己处理
  if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return

  if (event.key === 'Escape' && cutoutState.value.phase === 'processing') {
    event.preventDefault()
    cancelCutout(selectedImage.value)
    return
  }

  if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.altKey) {
    const phase = cutoutState.value.phase
    if (phase !== 'idle' && phase !== 'failed') return
    event.preventDefault()
    startCutout(selectedImage.value)
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<style scoped>
.library {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 1600px;
  height: 100%;
  margin: 0 auto;
}

.library__header {
  flex: none;
  margin-bottom: 12px;
}

.library__actions {
  display: flex;
  gap: 10px;
  align-items: center;
}

.model-select {
  width: 196px;
}

.library__body {
  display: flex;
  flex: 1;
  min-height: 0;
}

.state__text {
  margin: 0;
  font-size: 14px;
  color: var(--text-muted);
}

.state__hint {
  font-size: 12px;
  color: var(--text-muted);
}

/* ---------- 三栏工作区 ---------- */

.studio {
  display: grid;
  flex: 1;
  grid-template-columns: 216px minmax(0, 1fr) minmax(0, 1fr);
  gap: 14px;
  min-height: 0;
}

.studio__list {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  border: 1px solid var(--surface-border);
  border-radius: 14px;
  background: var(--folder-bg);
}

.studio__scroll {
  flex: 1;
  min-height: 0;
  padding: 6px;
}

.file-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.file-row {
  position: relative;
}

.file {
  display: flex;
  gap: 10px;
  align-items: center;
  width: 100%;
  /* 右侧留出角标/次要按钮的位置，避免长文件名被遮住 */
  padding: 6px 52px 6px 8px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

/* hover 才出现，避免列表被次要操作填满 */
.file__run {
  position: absolute;
  top: 50%;
  right: 6px;
  padding: 2px 8px;
  border: 1px solid var(--surface-border);
  border-radius: 8px;
  background: var(--surface);
  font-family: inherit;
  font-size: 11px;
  color: var(--text-muted);
  cursor: pointer;
  opacity: 0;
  transform: translateY(-50%);
  transition:
    opacity 0.15s ease,
    color 0.15s ease;
}

.file-row:hover .file__run,
.file__run:focus-visible {
  opacity: 1;
}

.file__run:hover {
  color: var(--text);
}

.file__badge {
  position: absolute;
  top: 50%;
  right: 12px;
  display: flex;
  transform: translateY(-50%);
  pointer-events: none;
}

.dot {
  display: block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.dot--done {
  background: #22a06b;
}

.dot--failed {
  background: #e5484d;
}

.file:hover {
  background: rgba(127, 127, 127, 0.1);
}

.file--active {
  background: rgba(59, 110, 246, 0.14);
}

.file__thumb {
  flex: none;
  width: 36px;
  height: 36px;
  object-fit: cover;
  border: 1px solid var(--surface-border);
  border-radius: 8px;
  background: rgba(127, 127, 127, 0.12);
}

.file__name {
  overflow: hidden;
  font-family: ui-monospace, SFMono-Regular, Consolas, 'Courier New', monospace;
  font-size: 12px;
  color: var(--text-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file--active .file__name {
  color: var(--text);
  font-weight: 600;
}

.studio__pane {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  border: 1px solid var(--surface-border);
  border-radius: 14px;
  background: var(--folder-bg);
}

.pane__bar {
  display: flex;
  flex: none;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  border-bottom: 1px solid var(--surface-border);
}

.pane__title {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.4px;
  color: var(--text-muted);
}

.pane__name {
  overflow: hidden;
  font-family: ui-monospace, SFMono-Regular, Consolas, 'Courier New', monospace;
  font-size: 12px;
  color: var(--text-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pane__canvas {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  min-height: 0;
  padding: 14px;
  overflow: hidden;
}

.pane__image {
  max-width: 100%;
  max-height: 100%;
}

/* 窄窗口时收缩左栏，三栏仍保持可见 */
@media (max-width: 1000px) {
  .studio {
    grid-template-columns: 184px minmax(0, 1fr) minmax(0, 1fr);
  }
}
</style>
