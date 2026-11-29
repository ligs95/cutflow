import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  main: {
    build: {
      rollupOptions: {
        // 推理进程单独打包：主进程不加载 ONNX Runtime，退出时不会被原生销毁流程卡住
        input: {
          index: resolve('src/main/index.ts'),
          'cutout/worker': resolve('src/main/cutout/worker.ts')
        }
      }
    }
  },
  preload: {},
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src')
      }
    },
    plugins: [vue()]
  }
})
