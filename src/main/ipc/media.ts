import { ipcMain } from 'electron'
import { readdir, stat } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { IMAGE_EXTENSIONS, MAX_IMAGE_COUNT, MEDIA_SCHEME } from '../../shared/media'
import type { ImageFile } from '../../shared/media'
import type { MediaAccess } from '../media-access'

export function registerMediaIpc(access: MediaAccess): void {
  // 列出目录下的图片文件（不递归，按文件名自然排序）
  ipcMain.handle('media:listImages', async (_event, dirPath?: unknown): Promise<ImageFile[]> => {
    if (typeof dirPath !== 'string' || !dirPath.trim()) {
      throw new Error('无效的文件夹路径')
    }

    const root = resolve(dirPath)
    const rootStats = await stat(root).catch(() => null)
    if (!rootStats?.isDirectory()) {
      throw new Error('文件夹不存在或不可访问')
    }

    // 每次列目录都同步协议的可访问范围，避免跨目录读取
    access.setSourceRoot(root)

    const entries = await readdir(root, { withFileTypes: true })
    return entries
      .filter((entry) => entry.isFile() && IMAGE_EXTENSIONS.has(extname(entry.name).toLowerCase()))
      .sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
      )
      .slice(0, MAX_IMAGE_COUNT)
      .map((entry) => {
        const filePath = join(root, entry.name)
        return {
          name: entry.name,
          path: filePath,
          url: `${MEDIA_SCHEME}://local/?path=${encodeURIComponent(filePath)}`
        }
      })
  })
}
