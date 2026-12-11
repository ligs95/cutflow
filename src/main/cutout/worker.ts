import type { WorkerRequest, WorkerResponse } from './protocol'
import { cutoutImage } from './engine'
import { MODELS } from './specs'

/**
 * 推理进程入口
 * ONNX Runtime 放在独立进程里跑：BiRefNet 推理后主进程会卡在原生销毁阶段无法退出，
 * 隔离到子进程后主进程只负责收发消息，退出时直接结束子进程即可
 */
const port = process.parentPort

const cancelled = new Set<number>()

function send(message: WorkerResponse): void {
  port.postMessage(message)
}

async function handleRun(request: Extract<WorkerRequest, { type: 'run' }>): Promise<void> {
  const { id, sourcePath, modelId, modelPath, resolution } = request

  try {
    const image = await cutoutImage({
      sourcePath,
      spec: MODELS[modelId],
      modelPath,
      resolution,
      onStage: (stage) => send({ id, type: 'stage', stage }),
      isCancelled: () => cancelled.has(id)
    })

    if (!image) {
      send({ id, type: 'cancelled' })
      return
    }

    send({ id, type: 'done', png: image.png, width: image.width, height: image.height })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error('[cutflow] 抠图进程出错:', error)
    send({ id, type: 'error', message })
  } finally {
    cancelled.delete(id)
  }
}

port.on('message', (event) => {
  const request = event.data as WorkerRequest
  if (request.type === 'run') {
    void handleRun(request)
    return
  }
  cancelled.add(request.id)
})
