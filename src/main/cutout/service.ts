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

/** 进程崩溃后的重试次数：换新进程重跑一次，避免单张失败中断整批 */
const MAX_RETRIES = 1

interface PendingRun {
  request: CutoutRequest
  resolve: (image: CutoutImage | null) => void
  reject: (error: Error) => void
  timer: NodeJS.Timeout
  /** 已重试次数，进程崩溃后换新进程重跑，避免单次崩溃让整批任务中断 */
  attempts: number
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
    child.on('exit', (code) => {
      // 旧进程退出时可能已经有新进程接管，别误清新进程的任务
      if (this.child !== child) return

      this.child = null
      console.error('[cutflow] 抠图进程退出，code =', code)

      // 进程意外退出：先换新进程重跑一次，仍失败才把任务标记为失败
      const pending = [...this.pending]
      this.pending.clear()
      for (const [id, run] of pending) {
        if (run.attempts < MAX_RETRIES) {
          run.attempts += 1
          this.pending.set(id, run)
          this.dispatch(id)
          continue
        }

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
      run.request.onStage?.(message.stage)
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

    this.ensureChild()
    const id = this.nextId++

    return new Promise<CutoutImage | null>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error('抠图超时，请重试'))
        // 进程可能已经卡死，直接结束，下次调用会重新拉起
        this.dispose()
      }, RUN_TIMEOUT_MS)

      this.pending.set(id, {
        request,
        resolve,
        reject,
        timer,
        attempts: 0
      })

      this.dispatch(id)
    })
  }

  /** 把任务投递给推理进程；进程崩溃重启后用同一入口重发 */
  private dispatch(id: number): void {
    const run = this.pending.get(id)
    if (!run) return

    try {
      this.ensureChild().postMessage({
        id,
        type: 'run',
        sourcePath: run.request.sourcePath,
        modelId: run.request.modelId,
        modelPath: run.request.modelPath,
        resolution: run.request.resolution
      })
    } catch (error) {
      // 投递失败（进程刚好退出）不再重试，直接让调用方感知
      this.pending.delete(id)
      clearTimeout(run.timer)
      run.reject(error instanceof Error ? error : new Error(String(error)))
    }
  }

  /** 取消某张图片正在进行的任务 */
  cancel(sourcePath: string): boolean {
    if (!this.child) return false

    let cancelled = false
    for (const [id, run] of this.pending) {
      if (run.request.sourcePath !== sourcePath) continue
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
