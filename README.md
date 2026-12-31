# CutFlow

本地运行的批量抠图桌面应用。选择一个图片目录，逐张送入 ONNX 分割模型推理，输出透明底 PNG 到同级的「目录名_result」文件夹。全程离线，图片不上传。

![CutFlow 抠图结果界面](docs/images/result.png)

> 使用说明见 [docs/使用指南.md](docs/使用指南.md)；详细的项目介绍（目录结构、运行时架构、关键设计）见 [docs/项目介绍.md](docs/项目介绍.md)。

## 下载

**官方安装包已内置 BiRefNet 轻量版和 BRIA RMBG-1.4。** 安装后选择图片文件夹就能离线抠图，无需另行下载模型或设置存放路径。

前往 [GitHub Releases](https://github.com/ligs95/cutflow/releases/latest)，在 **Assets** 中按设备选择安装包。

| 设备                    | 安装包文件名后缀 |
| ----------------------- | ---------------- |
| Windows x64             | `-setup.exe`     |
| Mac（Apple M 系列芯片） | `-arm64.dmg`     |
| Mac（Intel 处理器）     | `-x64.dmg`       |

不确定 Mac 使用哪种芯片时，打开苹果菜单中的「关于本机」，查看「芯片」或「处理器」。[查看安装步骤](docs/使用指南.md#下载与安装)

项目主页（GitHub Pages）：<https://ligs95.github.io/cutflow/>

## 功能

- 选择工作目录，自动列出图片（JPG / PNG / GIF / WebP / AVIF / BMP / SVG / ICO，最多 500 张，自然排序）
- 三栏工作区：文件列表 / 原图 / 抠图结果，切图不打断进行中的任务
- 单张抠图与批量抠图（串行执行，跳过尺寸配置相同的已完成图片，可随时停止）
- 输出分辨率可选：原图、最长边 1024 / 2048 / 4096 px，或自定义 1–32768 整数像素；等比缩小、不放大，结果区显示实际尺寸
- 可在 BiRefNet 轻量版（质量优先）和 BRIA RMBG-1.4（速度优先）之间切换
- 分阶段进度提示、取消（Esc）、按住对比原图、耗时展示
- 最近使用目录（最多 6 条）、上次工作目录 / 模型 / 输出分辨率持久化
- 深浅色跟随系统

## 技术栈

Electron 44 · Vue 3 + TypeScript · Naive UI · ONNX Runtime（CPU 推理）· sharp · electron-vite · electron-builder

## 从源码运行

从源码运行抠图功能或在本地自行打包时，请先参阅[开发环境中的模型文件](docs/项目介绍.md#开发环境中的模型文件)。Intel Mac 开发者请使用 [x64 依赖安装步骤](docs/项目介绍.md#intel-mac-本地开发)，其他平台运行以下命令。

```bash
npm install
npm run dev
```

## 打包

GitHub Actions 的 `build-mac` 工作流分别构建和测试 arm64、x64。手动运行可下载测试包。推送 `v*` 版本标签时，两个构建都通过并且两份 DMG 齐全后才会发布到 GitHub Releases。

```bash
npm run build:win    # Windows 安装包（NSIS，向导式，可选安装目录）
npm run build:mac    # macOS dmg（需在 macOS 上构建）
npm run build:linux  # Linux（AppImage / snap / deb）
```

> 注意：仓库里请只保留一种包管理器的 lockfile。`package-lock.json` 与 `pnpm-lock.yaml` 同时存在时，electron-builder 会退化为按「启动构建的命令」猜测包管理器，用 pnpm 启动而依赖是 npm 安装的，会导致 `sharp` / `onnxruntime-node` 漏打包。

## 已知限制

- Mac 安装包尚未使用 Apple 开发者证书签名和公证，首次打开时可能出现系统提示。
- 模型输出为 1024×1024 遮罩，超大图边缘相对柔和

## 许可证

[MIT](LICENSE)
