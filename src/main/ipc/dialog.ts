import { BrowserWindow, dialog, ipcMain } from 'electron'
import type { OpenDialogOptions } from 'electron'
import { stat } from 'node:fs/promises'

export function registerDialogIpc(): void {
  // 选择文件夹：只暴露这一个固定通道，不向渲染进程开放任意 IPC 调用
  ipcMain.handle(
    'dialog:openDirectory',
    async (event, defaultPath?: unknown): Promise<string | null> => {
      const win = BrowserWindow.fromWebContents(event.sender)
      const options: OpenDialogOptions = {
        title: '选择文件夹',
        properties: ['openDirectory', 'createDirectory'],
        // 仅接受合法字符串作为默认目录，避免渲染进程传入异常值
        defaultPath: typeof defaultPath === 'string' && defaultPath.trim() ? defaultPath : undefined
      }

      // 绑定到发起请求的窗口，使对话框成为模态窗口
      const { canceled, filePaths } = win
        ? await dialog.showOpenDialog(win, options)
        : await dialog.showOpenDialog(options)

      // 用户取消或未选中目录时统一返回 null
      return canceled || filePaths.length === 0 ? null : filePaths[0]
    }
  )

  // 校验目录是否仍然存在：用于清理"最近使用"里已失效的路径
  // 只返回布尔值，不把文件系统细节暴露给渲染进程
  ipcMain.handle('fs:isDirectory', async (_event, targetPath?: unknown): Promise<boolean> => {
    if (typeof targetPath !== 'string' || !targetPath.trim()) return false

    try {
      const stats = await stat(targetPath)
      return stats.isDirectory()
    } catch {
      // 路径不存在、无权限、软链接失效等情况统一视为不可用
      return false
    }
  })
}
