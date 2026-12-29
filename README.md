# CutFlow

本地运行的批量抠图桌面应用。选择一个图片目录，逐张送入 ONNX 分割模型推理，输出透明底 PNG 到同级的「目录名_result」文件夹。全程离线，图片不上传。

![CutFlow 抠图结果界面](docs/images/result.png)

> 使用说明见 [docs/使用指南.md](docs/使用指南.md)；详细的项目介绍（目录结构、运行时架构、关键设计）见 [docs/项目介绍.md](docs/项目介绍.md)。

## 下载

前往 [GitHub Releases](https://github.com/ligs95/cutflow/releases/latest) 下载最新安装包（当前提供 macOS Apple Silicon / ARM64，安装包已内置模型权重）。

项目主页（GitHub Pages）：<https://ligs95.github.io/cutflow/>

## 功能

- 选择工作目录，自动列出图片（JPG / PNG / GIF / WebP / AVIF / BMP / SVG / ICO，最多 500 张，自然排序）
- 三栏工作区：文件列表 / 原图 / 抠图结果，切图不打断进行中的任务
- 单张抠图与批量抠图（串行执行，跳过尺寸配置相同的已完成图片，可随时停止）
- 输出分辨率可选：原图、最长边 1024 / 2048 / 4096 px，或自定义 1–32768 整数像素；等比缩小、不放大，结果区显示实际尺寸
- 双模型可选：BiRefNet 轻量版（质量优先）与 BRIA RMBG-1.4（速度优先），模型缺失时自动禁用
- 分阶段进度提示、取消（Esc）、按住对比原图、耗时展示
- 最近使用目录（最多 6 条）、上次工作目录 / 模型 / 输出分辨率持久化
- 深浅色跟随系统

## 技术栈

Electron 44 · Vue 3 + TypeScript · Naive UI · ONNX Runtime（CPU 推理）· sharp · electron-vite · electron-builder

## 快速开始

```bash
npm install
npm run dev
```

### 模型权重

权重体积大，不纳入版本管理，需要手动放到 `resources/models/`：

```
resources/models/
  birefnet-general-lite/birefnet-general-lite.onnx   244 MB  默认，主体判断最稳，约 6-10 秒/张
  bria-rmbg/bria-rmbg.onnx                           176 MB  速度优先，约 0.5-2 秒/张
```

不放置也不影响应用运行，对应模型会在界面上显示「未安装」。

## 打包

```bash
npm run build:win    # Windows 安装包（NSIS，向导式，可选安装目录）
npm run build:mac    # macOS dmg（需在 macOS 上构建）
npm run build:linux  # Linux（AppImage / snap / deb）
```

> 注意：仓库里请只保留一种包管理器的 lockfile。`package-lock.json` 与 `pnpm-lock.yaml` 同时存在时，electron-builder 会退化为按「启动构建的命令」猜测包管理器，用 pnpm 启动而依赖是 npm 安装的，会导致 `sharp` / `onnxruntime-node` 漏打包。

## 已知限制

- 模型权重需手动放置，仓库不包含
- macOS 产物未签名未公证，首次打开需右键「打开」或 `xattr -cr`；当前 `onnxruntime-node` 仅提供 darwin/arm64 二进制，Intel Mac 上推理不可用
- 模型输出为 1024×1024 遮罩，超大图边缘相对柔和

## 许可证

[MIT](LICENSE)
