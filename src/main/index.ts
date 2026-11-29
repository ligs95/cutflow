import { app, shell, BrowserWindow } from 'electron'
import { join } from 'node:path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { createMediaAccess, registerMediaProtocol, registerMediaScheme } from './media-access'
import { registerDialogIpc } from './ipc/dialog'
import { registerMediaIpc } from './ipc/media'
import { registerCutoutIpc } from './ipc/cutout'
import { cutoutService } from './cutout/service'
// `?asset` 让 electron-vite 在构建时把图标复制到产物目录并返回运行时可用的绝对路径
// 使用 PNG 作为窗口图标：Linux/Windows 均可解析，macOS 由 app bundle 的 icns 提供
import icon from '../../resources/icon.png?asset'

// 协议特权必须在 app ready 之前注册，因此放在模块顶层执行
registerMediaScheme()

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,
    // macOS 的窗口/程序图标来自 app bundle，无需在此指定
    ...(process.platform === 'darwin' ? {} : { icon }),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // 协议白名单在图片列表与抠图之间共享，实例只创建一次
  const access = createMediaAccess()
  registerMediaProtocol(access)
  registerDialogIpc()
  registerMediaIpc(access)
  registerCutoutIpc(access)

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

/**
 * 退出前结束推理进程
 * 推理跑在 utility process 里，主进程退出时直接结束它，避免 ONNX Runtime 的原生销毁流程拖住主进程
 */
app.on('before-quit', () => {
  cutoutService.dispose()
})
