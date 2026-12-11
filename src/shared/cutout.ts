/** 主进程与渲染进程共享的抠图相关类型 */

/** 单张图片的抠图阶段，渲染进程据此决定结果区展示 */
export type CutoutPhase = 'idle' | 'processing' | 'done' | 'failed'

/** 可选抠图模型标识 */
export type CutoutModelId = 'birefnet-lite' | 'rmbg14'

/** 默认模型：主体判断最稳，适合作为兜底 */
export const DEFAULT_CUTOUT_MODEL: CutoutModelId = 'birefnet-lite'

/** 自定义最长边的像素上限，避免异常尺寸传入图片处理管线 */
export const MAX_CUTOUT_EDGE = 32768

/** 输出尺寸：原图或等比缩小后的最长边上限（像素），不放大小图 */
export type CutoutResolution = 'original' | number

export function isCutoutResolution(value: unknown): value is CutoutResolution {
  return (
    value === 'original' ||
    (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_CUTOUT_EDGE)
  )
}

/** 模型列表项：模型文件缺失时 available 为 false，界面上禁用 */
export interface CutoutModelInfo {
  id: CutoutModelId
  /** 展示名 */
  label: string
  /** 一句话说明（质量/速度特征） */
  hint: string
  /** 模型文件是否已就位 */
  available: boolean
}

/** 主进程在抠图过程中推送的阶段，用于给出有意义的进度提示 */
export type CutoutStage = 'loading' | 'inference' | 'compositing'

export interface CutoutProgress {
  /** 源图绝对路径，渲染进程据此匹配所属任务 */
  path: string
  stage: CutoutStage
}

/** 一次抠图的产物 */
export interface CutoutResult {
  /** 结果文件绝对路径（位于源目录同级的结果目录下） */
  path: string
  /** 可直接用于 <img src> 的自定义协议地址 */
  url: string
  /** 处理耗时（毫秒） */
  durationMs: number
  /** 结果文件字节数 */
  size: number
  /** 实际输出像素尺寸 */
  width: number
  height: number
  /** 本次任务选择的输出尺寸 */
  resolution: CutoutResolution
}

/**
 * 主进程返回的执行结果
 * 取消是用户的正常操作，单独区分，避免被当作失败弹错误
 */
export type CutoutOutcome = { status: 'done'; result: CutoutResult } | { status: 'cancelled' }
