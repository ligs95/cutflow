import { ElectronAPI } from '@electron-toolkit/preload'
import type { ImageFile } from '../shared/media'
import type {
  CutoutModelId,
  CutoutModelInfo,
  CutoutOutcome,
  CutoutProgress,
  CutoutResolution
} from '../shared/cutout'

/** preload 通过 contextBridge 暴露给渲染进程的自定义 API */
export interface Api {
  /** 打开系统文件夹选择框，取消时返回 null */
  openDirectory: (defaultPath?: string) => Promise<string | null>
  /** 校验路径是否仍是一个可用目录（用于清理失效的最近记录） */
  isDirectory: (targetPath: string) => Promise<boolean>
  /** 列出目录下的图片文件（不递归） */
  listImages: (dirPath: string) => Promise<ImageFile[]>
  /** 列出可用抠图模型 */
  listCutoutModels: () => Promise<CutoutModelInfo[]>
  /** 对指定图片执行抠图，取消时返回 cancelled 状态 */
  runCutout: (
    sourcePath: string,
    modelId?: CutoutModelId,
    resolution?: CutoutResolution
  ) => Promise<CutoutOutcome>
  /** 订阅抠图阶段变化，返回取消订阅函数 */
  onCutoutProgress: (listener: (progress: CutoutProgress) => void) => () => void
  /** 取消正在进行的抠图，返回是否成功取消 */
  cancelCutout: (sourcePath: string) => Promise<boolean>
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: Api
  }
}
