import sharp from 'sharp'
import type { InferenceSession, Tensor } from 'onnxruntime-node'
import type { CutoutResolution, CutoutStage } from '../../shared/cutout'
import type { CutoutModelSpec } from './specs'

/** 模型输入边长（两个模型都是 1024） */
const INPUT_SIZE = 1024

/**
 * 宽高比超出该区间才启用保比例推理（letterbox）
 * 长条图直接拉伸会把短边分辨率压没，必须保比例；正常比例拉伸反而更准
 */
const RATIO_LO = 0.55
const RATIO_HI = 1.8

/**
 * 推理串行执行
 * 单张 1024×1024 推理已经吃满 CPU，并发只会互相拖慢并放大内存峰值
 */
let queue: Promise<unknown> = Promise.resolve()

function exclusive<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task, task)
  queue = result.then(
    () => undefined,
    () => undefined
  )
  return result
}

/**
 * 当前加载的会话
 * 同一时间只保留一个模型：切模型时释放旧会话，避免两份权重同时驻留内存
 */
let cached: { path: string; session: InferenceSession } | null = null

async function getSession(modelPath: string): Promise<InferenceSession> {
  if (cached?.path === modelPath) return cached.session

  if (cached) {
    const previous = cached
    cached = null
    await previous.session.release().catch(() => undefined)
  }

  const ort = await import('onnxruntime-node')
  // 统一走 CPU：BiRefNet 在 DirectML 上会崩，RMBG 在 CPU 上也已足够快（实测比 DML 更快）
  const session = await ort.InferenceSession.create(modelPath, {
    executionProviders: ['cpu'],
    graphOptimizationLevel: 'all',
    // 关闭内存池：默认池会让 BiRefNet 常驻 4-6GB 内存（且逐次增长），
    // 关闭后稳定在 340MB 左右，单张推理只慢约 10%
    enableCpuMemArena: false,
    // 必须同时关闭内存复用模式：没有内存池托底时，复用模式把首轮推理的缓冲区地址缓存下来，
    // 首轮结束后这些缓冲区被释放，第二次推理写进已释放内存，进程直接崩溃
    // （Electron 里表现为批量抠图跑到第二张就「抠图进程异常退出」）
    enableMemPattern: false
  })

  cached = { path: modelPath, session }
  return session
}

export interface CutoutRunOptions {
  /** 源图绝对路径 */
  sourcePath: string
  spec: CutoutModelSpec
  /** 权重文件绝对路径 */
  modelPath: string
  /** 输出最长边限制，省略时保留原图尺寸 */
  resolution?: CutoutResolution
  /** 阶段回调，用于界面进度提示 */
  onStage?: (stage: CutoutStage) => void
  /** 取消检查：推理本身无法中断，只在阶段切换处生效 */
  isCancelled?: () => boolean
}

export interface CutoutImage {
  png: Buffer
  width: number
  height: number
}

/** 执行一次抠图；返回 null 表示任务已被取消 */
export function cutoutImage(options: CutoutRunOptions): Promise<CutoutImage | null> {
  return exclusive(() => runCutout(options))
}

async function runCutout(options: CutoutRunOptions): Promise<CutoutImage | null> {
  const { sourcePath, spec, modelPath, resolution = 'original', onStage, isCancelled } = options
  const cancelled = (): boolean => isCancelled?.() === true

  onStage?.('loading')
  const session = await getSession(modelPath)
  if (cancelled()) return null

  // 解码保持原图尺寸：这里一旦缩放，输出分辨率就会低于原图
  // EXIF 方向交给 rotate()，info 拿到的是旋转后的真实尺寸
  const sourceMeta = await sharp(sourcePath).metadata()
  const { data, info } = await sharp(sourcePath)
    .rotate()
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  const width = info.width
  const height = info.height
  if (!width || !height) {
    throw new Error('无法解析该图片的尺寸')
  }

  // 极端长条才保比例，其余情况直接拉伸（与 Python 版本一致）
  const aspect = width / height
  const keepRatio = aspect < RATIO_LO || aspect > RATIO_HI
  const scaledW = keepRatio
    ? Math.max(1, Math.round(width * (INPUT_SIZE / Math.max(width, height))))
    : INPUT_SIZE
  const scaledH = keepRatio
    ? Math.max(1, Math.round(height * (INPUT_SIZE / Math.max(width, height))))
    : INPUT_SIZE
  const offsetX = Math.floor((INPUT_SIZE - scaledW) / 2)
  const offsetY = Math.floor((INPUT_SIZE - scaledH) / 2)

  // 用边缘像素复制填充，避免黑/白边框干扰浅色主体的边界判断
  let pipeline = sharp(data, { raw: { width, height, channels: 4 } }).resize(scaledW, scaledH, {
    fit: 'fill',
    kernel: 'lanczos3'
  })
  if (keepRatio) {
    pipeline = pipeline.extend({
      top: offsetY,
      bottom: INPUT_SIZE - scaledH - offsetY,
      left: offsetX,
      right: INPUT_SIZE - scaledW - offsetX,
      extendWith: 'copy'
    })
  }
  const modelImage = await pipeline.raw().toBuffer({ resolveWithObject: true })
  if (modelImage.info.channels !== 4) {
    throw new Error('图片解码结果异常，无法继续推理')
  }
  const pixels = modelImage.data

  // HWC → NCHW 并归一化
  const plane = INPUT_SIZE * INPUT_SIZE
  const input = new Float32Array(plane * 3)
  for (let i = 0; i < plane; i++) {
    const p = i * 4
    input[i] = (pixels[p] / 255 - spec.mean[0]) / spec.std[0]
    input[plane + i] = (pixels[p + 1] / 255 - spec.mean[1]) / spec.std[1]
    input[plane * 2 + i] = (pixels[p + 2] / 255 - spec.mean[2]) / spec.std[2]
  }

  if (cancelled()) return null

  onStage?.('inference')
  const ort = await import('onnxruntime-node')
  const tensor: Tensor = new ort.Tensor('float32', input, [1, 3, INPUT_SIZE, INPUT_SIZE])
  const outputs = await session.run({ [session.inputNames[0]]: tensor })
  const prediction = outputs[session.outputNames[0]].data as Float32Array

  if (cancelled()) return null

  onStage?.('compositing')

  // 输出转 0-1：BiRefNet 是 logits 需要 sigmoid，RMBG 直接做 min-max 归一化
  let min = Infinity
  let max = -Infinity
  if (!spec.sigmoid) {
    for (let i = 0; i < prediction.length; i++) {
      const v = prediction[i]
      if (v < min) min = v
      if (v > max) max = v
    }
  }

  // 裁掉 letterbox 填充区，再按实际输出尺寸放大
  const cropped = Buffer.allocUnsafe(scaledW * scaledH)
  for (let y = 0; y < scaledH; y++) {
    const rowStart = (offsetY + y) * INPUT_SIZE + offsetX
    for (let x = 0; x < scaledW; x++) {
      const raw = prediction[rowStart + x]
      const value = spec.sigmoid ? 1 / (1 + Math.exp(-raw)) : (raw - min) / (max - min + 1e-8)
      cropped[y * scaledW + x] = Math.round(Math.min(1, Math.max(0, value)) * 255)
    }
  }

  // 单通道 raw 经 sharp 缩放默认会扩成 3 通道，必须显式限制为灰度
  // fit 必须显式指定为 fill：默认的 cover 会裁切，导致遮罩与原图错位
  const mask = await sharp(cropped, { raw: { width: scaledW, height: scaledH, channels: 1 } })
    .resize(width, height, { fit: 'fill', kernel: 'lanczos3' })
    .toColourspace('b-w')
    .raw()
    .toBuffer()
  if (mask.length !== width * height) {
    throw new Error('遮罩尺寸异常，无法生成结果')
  }

  // 把遮罩写入透明通道，得到最终 RGBA
  const rgba = Buffer.allocUnsafe(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    const s = i * 4
    rgba[s] = data[s]
    rgba[s + 1] = data[s + 1]
    rgba[s + 2] = data[s + 2]
    rgba[s + 3] = Math.round((data[s + 3] * mask[i]) / 255)
  }

  // 从 raw 重建 PNG 会丢掉密度信息，不写回去的话 PS/预览里会显示成 72 ppi
  let output = sharp(rgba, { raw: { width, height, channels: 4 } }).png({ compressionLevel: 6 })
  if (resolution !== 'original') {
    output = output.resize(resolution, resolution, {
      fit: 'inside',
      withoutEnlargement: true,
      kernel: 'lanczos3'
    })
  }
  if (sourceMeta.density) {
    output = output.withMetadata({ density: sourceMeta.density })
  }
  const { data: png, info: outputInfo } = await output.toBuffer({ resolveWithObject: true })

  if (cancelled()) return null

  return { png, width: outputInfo.width, height: outputInfo.height }
}
