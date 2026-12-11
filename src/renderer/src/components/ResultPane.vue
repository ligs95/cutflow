<template>
  <section class="pane">
    <header class="pane__bar">
      <span class="pane__title">抠图结果</span>

      <div v-if="state.phase === 'done' && state.result" class="pane__tools">
        <span class="pane__badge">已完成 · {{ durationText }}</span>
        <span
          class="pane__hold"
          @mousedown="comparing = true"
          @mouseup="comparing = false"
          @mouseleave="comparing = false"
          @touchstart.prevent="comparing = true"
          @touchend="comparing = false"
        >
          <n-button size="tiny" quaternary>按住对比</n-button>
        </span>
        <n-button size="tiny" quaternary :disabled="disabled" @click="emit('run')">
          重新抠图
        </n-button>
      </div>
    </header>

    <!-- 空闲：结果区的主要入口 -->
    <div v-if="state.phase === 'idle'" class="pane__canvas pane__canvas--checker">
      <div class="pane__empty">
        <n-empty size="small" description="尚未生成抠图结果">
          <template #extra>
            <span class="pane__hint">点击开始抠图，结果自动保存到「{{ resultFolder }}」</span>
          </template>
        </n-empty>
        <div class="pane__cta">
          <n-button type="primary" :disabled="!image || disabled" @click="emit('run')"
            >开始抠图</n-button
          >
          <span class="pane__kbd">Enter</span>
        </div>
      </div>
    </div>

    <!-- 处理中：保留原图作为底衬，表明正在处理哪一张 -->
    <div v-else-if="state.phase === 'processing'" class="pane__canvas pane__canvas--checker">
      <img v-if="image" class="pane__ghost" :src="image.url" alt="" />
      <div class="pane__overlay">
        <n-spin size="large" />
        <p class="pane__hint">{{ stageText }}</p>
        <n-button size="tiny" quaternary :disabled="disabled" @click="emit('cancel')">
          取消
        </n-button>
      </div>
    </div>

    <!-- 完成：默认展示结果，按住对比时换回原图 -->
    <div
      v-else-if="state.phase === 'done' && state.result"
      class="pane__canvas pane__canvas--checker"
    >
      <img
        class="pane__result"
        :src="comparing && image ? image.url : state.result.url"
        :alt="comparing ? '原图' : '抠图结果'"
      />
      <span v-if="comparing" class="pane__flag">原图</span>
      <span class="pane__dimensions">
        {{ state.result.width }} × {{ state.result.height }} px
      </span>
    </div>

    <!-- 失败 -->
    <div v-else class="pane__canvas">
      <div class="pane__empty">
        <n-result status="error" title="抠图失败" :description="state.error">
          <template #footer>
            <n-button size="small" :disabled="disabled" @click="emit('run')">重试</n-button>
          </template>
        </n-result>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { NButton, NEmpty, NResult, NSpin } from 'naive-ui'
import type { ImageFile } from '../../../shared/media'
import type { CutoutState } from '../composables/useCutout'

interface Props {
  /** 当前选中的原图，用于对比与处理中的底衬 */
  image: ImageFile | null
  /** 这张图自己的抠图状态 */
  state: CutoutState
  /** 结果自动保存的目录名，仅用于文案提示 */
  resultFolder: string
  /** 批量处理中禁用额外的单张操作 */
  disabled?: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  run: []
  cancel: []
}>()

/** 按住「对比」时临时显示原图 */
const comparing = ref(false)

const durationText = computed<string>(() => {
  const ms = props.state.result?.durationMs ?? 0
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`
})

/** 首次抠图要等模型加载，阶段提示能让长耗时显得正常 */
const stageText = computed<string>(() => {
  switch (props.state.stage) {
    case 'loading':
      return '正在加载模型…'
    case 'inference':
      return '正在识别主体…'
    case 'compositing':
      return '正在生成透明底…'
    default:
      return '正在抠图…'
  }
})
</script>

<style scoped>
.pane {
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
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  min-height: 41px;
  padding: 6px 10px 6px 14px;
  border-bottom: 1px solid var(--surface-border);
}

.pane__title {
  flex: none;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.4px;
  color: var(--text-muted);
}

.pane__tools {
  display: flex;
  gap: 2px;
  align-items: center;
  min-width: 0;
}

.pane__badge {
  margin-right: 6px;
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
}

.pane__hold {
  display: inline-flex;
}

.pane__canvas {
  position: relative;
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  min-height: 0;
  padding: 14px;
  overflow: hidden;
}

.pane__hint {
  max-width: 260px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-muted);
  text-align: center;
  overflow-wrap: anywhere;
}

.pane__kbd {
  padding: 2px 6px;
  border: 1px solid var(--surface-border);
  border-radius: 6px;
  font-family: ui-monospace, SFMono-Regular, Consolas, 'Courier New', monospace;
  font-size: 11px;
  color: var(--text-muted);
}

/* 透明底棋盘格：结果与空态共用 */
.pane__canvas--checker {
  --checker-color: rgba(15, 23, 42, 0.07);
  background-image:
    linear-gradient(45deg, var(--checker-color) 25%, transparent 25%),
    linear-gradient(-45deg, var(--checker-color) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, var(--checker-color) 75%),
    linear-gradient(-45deg, transparent 75%, var(--checker-color) 75%);
  background-position:
    0 0,
    0 8px,
    8px -8px,
    -8px 0;
  background-size: 16px 16px;
}

/* 空态放在实心卡片上，避免棋盘格干扰文字可读性 */
.pane__empty {
  display: flex;
  flex-direction: column;
  gap: 14px;
  align-items: center;
  padding: 18px 24px;
  border: 1px solid var(--surface-border);
  border-radius: 14px;
  background: var(--surface);
  backdrop-filter: blur(6px);
}

.pane__empty :deep(.n-empty__description) {
  color: var(--text-muted);
}

.pane__cta {
  display: flex;
  gap: 8px;
  align-items: center;
}

/* 处理中的原图底衬：压暗并轻微模糊，突出上方进度信息 */
.pane__ghost {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  padding: 14px;
  opacity: 0.45;
  filter: blur(1.5px);
}

.pane__overlay {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 12px;
  align-items: center;
  min-width: 168px;
  padding: 20px 26px;
  border: 1px solid var(--surface-border);
  border-radius: 14px;
  background: var(--surface);
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.14);
  backdrop-filter: blur(8px);
}

.pane__result {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  border-radius: 10px;
}

.pane__flag {
  position: absolute;
  top: 10px;
  left: 10px;
  padding: 2px 8px;
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.62);
  font-size: 11px;
  color: #fff;
}

.pane__dimensions {
  position: absolute;
  right: 10px;
  bottom: 10px;
  padding: 3px 8px;
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.62);
  font-size: 11px;
  color: #fff;
  pointer-events: none;
}

@media (prefers-color-scheme: dark) {
  .pane__canvas--checker {
    --checker-color: rgba(255, 255, 255, 0.07);
  }
}
</style>
