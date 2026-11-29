# cutflow

An Electron application with Vue and TypeScript

## Recommended IDE Setup

- [VSCode](https://code.visualstudio.com/) + [ESLint](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint) + [Prettier](https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode) + [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar)

## Project Setup

### Install

```bash
$ npm install
```

### Development

```bash
$ npm run dev
```

## 抠图模型

推理在主进程通过 `onnxruntime-node` 执行，图片解码与缩放用 `sharp`，模型权重放在 `resources/models`（体积大，未纳入版本管理）：

```
resources/models/
  birefnet-general-lite/birefnet-general-lite.onnx   244 MB  默认，主体判断最稳，约 6-10 秒/张
  bria-rmbg/bria-rmbg.onnx                           176 MB  速度优先，约 0.5-2 秒/张
```

缺少权重时从旧项目拷贝（路径按实际调整），或直接让界面上对应模型显示「未安装」：

```bash
cp -r D:/remove-bg/models/birefnet-general-lite D:/remove-bg/models/bria-rmbg resources/models/
```

打包时该目录由 electron-builder 的 `extraResources` 复制到安装目录的 `resources/models`，主进程通过 `process.resourcesPath` 读取。

### Build

```bash
# For windows
$ npm run build:win

# For macOS
$ npm run build:mac

# For Linux
$ npm run build:linux
```
