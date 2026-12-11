import { utilityProcess } from 'electron'
import type { UtilityProcess } from 'electron'
import { join } from 'node:path'
import type { CutoutModelId, CutoutResolution, CutoutStage } from '../../shared/cutout'
import type { WorkerRequest, WorkerResponse } from './protocol'

export interface CutoutRequest {
  sourcePath: string
  modelId: CutoutModelId
  modelPath: string
  resolution?: CutoutResolution
  /** 阶段回调，用于界面进度提示 */
  onStage?: (stage: CutoutStage) => void
}

export interface CutoutImage {
  png: Buffer
  width: number
  height: number
}

/** 单次推理超过该时长视为卡死，主动重建推理进程 */
const RUN_TIMEOUT_MS = 180_000

/** 空闲多久后释放推理进程：模型常驻会占 300-500MB，长时间不用就该还回去 */
const IDLE_SHUTDOWN_MS = 5 * 60_000

interface PendingRun {
  sourcePath: string
  onStage?: (stage: CutoutStage) => void
  resolve: (image: CutoutImage | null) => void
  reject: (error: Error) => void
  timer: NodeJS.Timeout
}

/**
 * 抠图推理服务
 * 推理放在 utility process 中执行：主进程不加载 ONNX Runtime，退出时不会被原生销毁阶段卡住，
 * 同时单个任务崩溃也不会拖垮界面
 */
class CutoutService {
  private child: UtilityProcess | null = null
  private pending = new Map<number, PendingRun>()
  private nextId = 1
  private idleTimer: NodeJS.Timeout | null = null

  /** 每次任务结束后重新计时，空闲期间把推理进程关掉 */
  private scheduleIdleShutdown(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer)
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null
      if (this.pending.size === 0) this.dispose()
    }, IDLE_SHUTDOWN_MS)
    this.idleTimer.unref()
  }

  private ensureChild(): UtilityProcess {
    if (this.child) return this.child

    const child = utilityProcess.fork(join(__dirname, 'cutout/worker.js'), [], {
      serviceName: 'cutflow-cutout'
    })

    // 消费子进程输出，避免管道写满后阻塞推理进程
    child.stdout?.on('data', (chunk: Buffer) => console.log('[cutout]', String(chunk).trim()))
    child.stderr?.on('data', (chunk: Buffer) => console.error('[cutout]', String(chunk).trim()))

    child.on('message', (message: WorkerResponse) => this.handleMessage(message))
    child.on('exit', () => {
      // 旧进程退出时可能已经有新进程接管，别误清新进程的任务
      if (this.child !== child) return

      // 进程意外退出时把所有等待中的任务标记为失败，下一次调用会重新拉起
      this.child = null
      const pending = [...this.pending.values()]
      this.pending.clear()
      for (const run of pending) {
        clearTimeout(run.timer)
        run.reject(new Error('抠图进程异常退出，请重试'))
      }
    })

    this.child = child
    return child
  }

  private handleMessage(message: WorkerResponse): void {
    const run = this.pending.get(message.id)
    if (!run) return

    if (message.type === 'stage') {
      run.onStage?.(message.stage)
      return
    }

    this.pending.delete(message.id)
    clearTimeout(run.timer)

    if (message.type === 'done') {
      run.resolve({
        png: Buffer.from(message.png.buffer, message.png.byteOffset, message.png.byteLength),
        width: message.width,
        height: message.height
      })
    } else if (message.type === 'cancelled') {
      run.resolve(null)
    } else {
      run.reject(new Error(message.message))
    }

    this.scheduleIdleShutdown()
  }

  /** 执行一次抠图；返回 null 表示任务已被取消 */
  run(request: CutoutRequest): Promise<CutoutImage | null> {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer)
      this.idleTimer = null
    }

    const child = this.ensureChild()
    const id = this.nextId++

    return new Promise<CutoutImage | null>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error('抠图超时，请重试'))
        // 进程可能已经卡死，直接结束，下次调用会重新拉起
        this.dispose()
      }, RUN_TIMEOUT_MS)

      this.pending.set(id, {
        sourcePath: request.sourcePath,
        onStage: request.onStage,
        resolve,
        reject,
        timer
      })

      child.postMessage({
        id,
        type: 'run',
        sourcePath: request.sourcePath,
        modelId: request.modelId,
        modelPath: request.modelPath,
        resolution: request.resolution
      })
    })
  }

  /** 取消某张图片正在进行的任务 */
  cancel(sourcePath: string): boolean {
    if (!this.child) return false

    let cancelled = false
    for (const [id, run] of this.pending) {
      if (run.sourcePath !== sourcePath) continue
      this.child.postMessage({ id, type: 'cancel' } satisfies WorkerRequest)
      cancelled = true
    }
    return cancelled
  }

  /** 结束推理进程：应用退出或空闲超时时调用 */
  dispose(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer)
      this.idleTimer = null
    }

    const child = this.child
    this.child = null
    if (!child) return

    const pending = [...this.pending.values()]
    this.pending.clear()
    for (const run of pending) {
      clearTimeout(run.timer)
      run.resolve(null)
    }

    child.kill()
  }
}

export const cutoutService = new CutoutService()
