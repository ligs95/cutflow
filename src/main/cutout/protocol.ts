import type { CutoutModelId, CutoutResolution, CutoutStage } from '../../shared/cutout'

/** 主进程发给推理进程的请求 */
export interface WorkerRunRequest {
  id: number
  type: 'run'
  sourcePath: string
  modelId: CutoutModelId
  modelPath: string
  resolution?: CutoutResolution
}

export interface WorkerCancelRequest {
  id: number
  type: 'cancel'
}

export type WorkerRequest = WorkerRunRequest | WorkerCancelRequest

/** 推理进程回给主进程的消息 */
export type WorkerResponse =
  | { id: number; type: 'stage'; stage: CutoutStage }
  | { id: number; type: 'done'; png: Uint8Array; width: number; height: number }
  | { id: number; type: 'cancelled' }
  | { id: number; type: 'error'; message: string }
