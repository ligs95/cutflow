import { ipcMain } from 'electron'
import { mkdir, stat, writeFile } from 'node:fs/promises'
import { basename, extname, join, resolve } from 'node:path'
import { MEDIA_SCHEME } from '../../shared/media'
import { isCutoutResolution } from '../../shared/cutout'
import type {
  CutoutModelId,
  CutoutModelInfo,
  CutoutOutcome,
  CutoutProgress,
  CutoutResult,
  CutoutStage
} from '../../shared/cutout'
import type { MediaAccess } from '../media-access'
import { cutoutService } from '../cutout/service'
import { DEFAULT_MODEL, isCutoutModelId, listCutoutModels, resolveModel } from '../cutout/models'

export function registerCutoutIpc(access: MediaAccess): void {
  // 可选模型列表：模型文件缺失时由渲染进程禁用对应选项
  ipcMain.handle('cutout:models', (): CutoutModelInfo[] => listCutoutModels())

  // 执行抠图：推理在独立进程中完成，结果直接写入「源目录名_result」
  ipcMain.handle(
    'cutout:run',
    async (
      event,
      rawPath?: unknown,
      rawModel?: unknown,
      rawResolution: unknown = 'original'
    ): Promise<CutoutOutcome> => {
      if (typeof rawPath !== 'string' || !rawPath.trim()) {
        throw new Error('无效的图片路径')
      }
      if (!isCutoutResolution(rawResolution)) {
        throw new Error('无效的输出分辨率')
      }

      const sourcePath = resolve(rawPath)
      // 只处理当前目录内的图片，避免渲染进程传入任意路径
      if (!access.isSourceFile(sourcePath)) {
        throw new Error('该图片不在当前文件夹内')
      }

      const sourceStats = await stat(sourcePath).catch(() => null)
      if (!sourceStats?.isFile()) {
        throw new Error('图片不存在或已被移动')
      }

      const modelId: CutoutModelId = isCutoutModelId(rawModel) ? rawModel : DEFAULT_MODEL
      const { path: modelPath } = resolveModel(modelId)
      // 提前确定结果目录：推理期间切换文件夹也不会写错位置
      const resultDir = access.getOutputDir()
      const startedAt = Date.now()

      // 阶段事件用于给出有意义的进度提示（首次使用要等模型加载）
      const onStage = (stage: CutoutStage): void => {
        if (event.sender.isDestroyed()) return
        const progress: CutoutProgress = { path: sourcePath, stage }
        event.sender.send('cutout:progress', progress)
      }

      const image = await cutoutService.run({
        sourcePath,
        modelId,
        modelPath,
        resolution: rawResolution,
        onStage
      })
      if (!image) return { status: 'cancelled' }

      await mkdir(resultDir, { recursive: true })

      // 结果与源图同名，统一转 PNG；重复抠图直接覆盖
      const resultPath = join(resultDir, `${basename(sourcePath, extname(sourcePath))}.png`)
      await writeFile(resultPath, image.png)

      const result: CutoutResult = {
        path: resultPath,
        url: `${MEDIA_SCHEME}://local/?path=${encodeURIComponent(resultPath)}&t=${Date.now()}`,
        durationMs: Date.now() - startedAt,
        size: image.png.byteLength,
        width: image.width,
        height: image.height,
        resolution: rawResolution
      }

      return { status: 'done', result }
    }
  )

  // 取消抠图：推理本身无法中断，由推理进程在下一个检查点退出
  ipcMain.handle('cutout:cancel', (_event, rawPath?: unknown): boolean => {
    if (typeof rawPath !== 'string') return false
    return cutoutService.cancel(resolve(rawPath))
  })
}
