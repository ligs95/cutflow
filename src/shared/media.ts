/** 主进程与渲染进程共享的媒体相关类型和常量 */

/** 承载本地图片的自定义协议名（需在 app ready 前注册特权） */
export const MEDIA_SCHEME = 'cutflow-media'

/** 支持的图片扩展名（统一小写并带点） */
export const IMAGE_EXTENSIONS: ReadonlySet<string> = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.webp',
  '.avif',
  '.bmp',
  '.svg',
  '.ico'
])

/** 单次最多返回的图片数量，避免超大目录拖垮渲染进程 */
export const MAX_IMAGE_COUNT = 500

export interface ImageFile {
  /** 文件名（含扩展名） */
  name: string
  /** 磁盘绝对路径 */
  path: string
  /** 可直接用于 <img src> 的自定义协议地址 */
  url: string
}
