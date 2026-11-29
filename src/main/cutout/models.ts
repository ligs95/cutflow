import { app } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_CUTOUT_MODEL } from '../../shared/cutout'
import type { CutoutModelId, CutoutModelInfo } from '../../shared/cutout'
import { MODELS } from './specs'
import type { CutoutModelSpec } from './specs'

export { DEFAULT_CUTOUT_MODEL as DEFAULT_MODEL }
export type { CutoutModelSpec }

export function isCutoutModelId(value: unknown): value is CutoutModelId {
  return typeof value === 'string' && Object.hasOwn(MODELS, value)
}

/**
 * 模型根目录
 * 开发时读源码目录下的 resources/models，打包后由 electron-builder 的 extraResources 放到 resources/models
 */
export function modelRoot(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'models')
    : join(app.getAppPath(), 'resources', 'models')
}

export function modelFile(spec: CutoutModelSpec): string {
  return join(modelRoot(), spec.file)
}

/** 提供给渲染进程的模型列表，缺失文件的模型标记为不可用 */
export function listCutoutModels(): CutoutModelInfo[] {
  return Object.values(MODELS).map((spec) => ({
    id: spec.id,
    label: spec.label,
    hint: spec.hint,
    available: existsSync(modelFile(spec))
  }))
}

/** 取出模型规格并确认权重文件存在，缺失时给出可操作的错误信息 */
export function resolveModel(id: CutoutModelId): { spec: CutoutModelSpec; path: string } {
  const spec = MODELS[id]
  const path = modelFile(spec)
  if (!existsSync(path)) {
    throw new Error(`缺少模型文件：${path}，请将模型放到 resources/models 后重启应用`)
  }
  return { spec, path }
}
