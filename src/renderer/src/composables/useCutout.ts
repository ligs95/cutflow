import { onScopeDispose, reactive } from 'vue'
import type {
  CutoutModelId,
  CutoutPhase,
  CutoutResolution,
  CutoutResult,
  CutoutStage
} from '../../../shared/cutout'
import { toErrorMessage } from '../utils/error'

/** 单张图片的抠图状态 */
export interface CutoutState {
  phase: CutoutPhase
  result: CutoutResult | null
  error: string
  /** 处理中的阶段，用于展示「加载模型/识别主体」等具体进度 */
  stage: CutoutStage | ''
}

export interface UseCutoutApi {
  /** 读取某张图片的状态；从未处理过的图片返回稳定的空闲状态 */
  stateOf: (path: string) => CutoutState
  /** 发起抠图，重复触发会被忽略 */
  run: (path: string, modelId?: CutoutModelId, resolution?: CutoutResolution) => Promise<void>
  /** 取消进行中的抠图，状态立即回到空闲 */
  cancel: (path: string) => Promise<void>
}

/** 尚未处理的图片共用的只读状态，避免每次读取都往 Map 里写数据 */
const IDLE_STATE: Readonly<CutoutState> = Object.freeze({
  phase: 'idle' as CutoutPhase,
  result: null,
  error: '',
  stage: '' as const
})

export function useCutout(): UseCutoutApi {
  // 以图片绝对路径为键：切换图片不打断任务，切回来能看到它自己的进度
  const states = reactive(new Map<string, CutoutState>())
  // 每次发起递增，用于丢弃过期请求的回写（取消后立刻重试时不会串状态）
  const tokens = new Map<string, number>()

  // 主进程推送的阶段事件：只更新仍处于处理中的任务
  if (typeof window.api?.onCutoutProgress === 'function') {
    const off = window.api.onCutoutProgress((progress) => {
      const state = states.get(progress.path)
      if (state?.phase === 'processing') state.stage = progress.stage
    })
    onScopeDispose(off)
  }

  function stateOf(path: string): CutoutState {
    return states.get(path) ?? (IDLE_STATE as CutoutState)
  }

  function ensure(path: string): CutoutState {
    const existing = states.get(path)
    if (existing) return existing

    states.set(path, { phase: 'idle', result: null, error: '', stage: '' })
    // 必须取回 Map 里的代理对象：直接改原始对象不会触发视图更新
    return states.get(path) as CutoutState
  }

  async function run(
    path: string,
    modelId?: CutoutModelId,
    resolution: CutoutResolution = 'original'
  ): Promise<void> {
    if (!path) return
    // 处理中不可重复触发，避免同一张图并发执行
    if (states.get(path)?.phase === 'processing') return

    const state = ensure(path)
    const token = (tokens.get(path) ?? 0) + 1
    tokens.set(path, token)
    const isLatest = (): boolean => tokens.get(path) === token

    state.phase = 'processing'
    state.error = ''
    state.result = null
    state.stage = 'loading'

    try {
      if (typeof window.api?.runCutout !== 'function') {
        throw new Error('preload 未就绪，无法执行抠图')
      }

      const outcome = await window.api.runCutout(path, modelId, resolution)
      if (!isLatest()) return

      if (outcome.status === 'cancelled') {
        state.phase = 'idle'
        state.stage = ''
        return
      }

      state.result = outcome.result
      state.phase = 'done'
      state.stage = ''
    } catch (error) {
      if (!isLatest()) return

      state.phase = 'failed'
      state.error = toErrorMessage(error, '抠图失败，请重试')
      state.stage = ''
      console.error('[cutflow] 抠图失败:', error)
    }
  }

  async function cancel(path: string): Promise<void> {
    if (states.get(path)?.phase !== 'processing') return

    try {
      if (typeof window.api?.cancelCutout === 'function') {
        await window.api.cancelCutout(path)
      }
    } catch (error) {
      // 取消失败不影响用户，任务结束后状态会被 run 覆盖
      console.error('[cutflow] 取消抠图失败:', error)
    }

    // 立即回到空闲，不必等待主进程的取消结果
    const state = states.get(path)
    if (state?.phase === 'processing') {
      state.phase = 'idle'
      state.stage = ''
    }
  }

  return { stateOf, run, cancel }
}
