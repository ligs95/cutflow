import type { CutoutModelId } from '../../shared/cutout'

/**
 * 模型规格
 * 预处理参数与旧的 Python 脚本保持一致，换模型时只需对照 cutout.py 的 mean/std
 */
export interface CutoutModelSpec {
  id: CutoutModelId
  /** 界面展示名 */
  label: string
  /** 选择器里的速度/质量说明 */
  hint: string
  /** resources/models 下的相对路径 */
  file: string
  /** 归一化均值与标准差（RGB 顺序，取值 0-1） */
  mean: readonly [number, number, number]
  std: readonly [number, number, number]
  /** 输出是否为 logits：BiRefNet 需要 sigmoid，RMBG 的图已含 Sigmoid */
  sigmoid: boolean
}

export const MODELS: Record<CutoutModelId, CutoutModelSpec> = {
  'birefnet-lite': {
    id: 'birefnet-lite',
    label: 'BiRefNet 轻量版',
    hint: '主体判断最稳，约 6-10 秒/张',
    file: 'birefnet-general-lite/birefnet-general-lite.onnx',
    mean: [0.485, 0.456, 0.406],
    std: [0.229, 0.224, 0.225],
    sigmoid: true
  },
  rmbg14: {
    id: 'rmbg14',
    label: 'BRIA RMBG-1.4',
    hint: '速度优先，约 0.5-2 秒/张',
    file: 'bria-rmbg/bria-rmbg.onnx',
    mean: [0.5, 0.5, 0.5],
    std: [1, 1, 1],
    sigmoid: false
  }
}
