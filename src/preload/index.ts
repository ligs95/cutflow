import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type { ImageFile } from '../shared/media'
import type {
  CutoutModelId,
  CutoutModelInfo,
  CutoutOutcome,
  CutoutProgress,
  CutoutResolution
} from '../shared/cutout'

// Custom APIs for renderer（保持最小暴露面）
const api = {
  /**
   * 打开系统文件夹选择框
   * @param defaultPath 可选，对话框打开时的默认目录
   * @returns 选中的绝对路径；用户取消时返回 null
   */
  openDirectory: (defaultPath?: string): Promise<string | null> =>
    ipcRenderer.invoke('dialog:openDirectory', defaultPath),

  /**
   * 校验路径是否仍是一个可用目录
   * @returns 目录存在且可访问时为 true
   */
  isDirectory: (targetPath: string): Promise<boolean> =>
    ipcRenderer.invoke('fs:isDirectory', targetPath),

  /**
   * 列出目录下的图片文件
   * @param dirPath 目标文件夹绝对路径
   */
  listImages: (dirPath: string): Promise<ImageFile[]> =>
    ipcRenderer.invoke('media:listImages', dirPath),

  /**
   * 列出可用抠图模型（含模型文件是否就位）
   */
  listCutoutModels: (): Promise<CutoutModelInfo[]> => ipcRenderer.invoke('cutout:models'),

  /**
   * 对指定图片执行抠图
   * @param sourcePath 源图绝对路径，必须位于当前查看的目录内
   * @param modelId 使用的模型，省略时由主进程用默认模型
   * @param resolution 输出分辨率，省略时保留原图尺寸
   */
  runCutout: (
    sourcePath: string,
    modelId?: CutoutModelId,
    resolution?: CutoutResolution
  ): Promise<CutoutOutcome> => ipcRenderer.invoke('cutout:run', sourcePath, modelId, resolution),

  /**
   * 订阅抠图阶段变化
   * @returns 取消订阅的函数
   */
  onCutoutProgress: (listener: (progress: CutoutProgress) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, progress: CutoutProgress): void =>
      listener(progress)
    ipcRenderer.on('cutout:progress', handler)
    return () => ipcRenderer.removeListener('cutout:progress', handler)
  },

  /**
   * 取消正在进行的抠图
   * @returns 是否成功取消了任务
   */
  cancelCutout: (sourcePath: string): Promise<boolean> =>
    ipcRenderer.invoke('cutout:cancel', sourcePath)
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
