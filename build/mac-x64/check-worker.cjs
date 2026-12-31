// CI 用当前项目的 Electron 运行打包后的 worker，覆盖 IPC、依赖加载、模型切换和退出。
const { app, utilityProcess } = require('electron')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { join, resolve } = require('node:path')
const fs = require('node:fs')

const [resourceDir, arch] = process.argv.slice(-2)
const resources = resolve(resourceDir)
const root = join(resources, 'app.asar')
const files = {
  rmbg14: 'bria-rmbg/bria-rmbg.onnx',
  'birefnet-lite': 'birefnet-general-lite/birefnet-general-lite.onnx'
}
let worker
let id = 0

function run(modelId) {
  id += 1
  const stages = []
  return new Promise((accept, reject) => {
    function onMessage(message) {
      if (message.id !== id) return
      if (message.type === 'stage') return stages.push(message.stage)
      worker.off('message', onMessage)
      if (message.type === 'done') accept({ png: Buffer.from(message.png), stages })
      else reject(new Error(message.message || message.type))
    }
    worker.on('message', onMessage)
    worker.postMessage({
      id, type: 'run', modelId, resolution: 'original',
      sourcePath: resolve('resources/icon.png'),
      modelPath: join(resources, 'models', files[modelId])
    })
  })
}

async function main() {
  assert.equal(process.arch, arch)
  const ortDir = join(root, 'node_modules/onnxruntime-node')
  const version = JSON.parse(fs.readFileSync(join(ortDir, 'package.json'), 'utf8')).version
  if (arch === 'x64') assert.equal(version, '1.23.2')
  console.log('Electron', process.versions.electron, process.platform, arch, 'ORT', version)
  const sharp = require(join(root, 'node_modules/sharp'))
  const input = await sharp('resources/icon.png').metadata()
  worker = utilityProcess.fork(join(root, 'out/main/cutout/worker.js'))
  const exited = once(worker, 'exit')
  const earlyExit = exited.then(([code]) => { throw new Error('worker exited early, code ' + code) })
  for (const model of ['rmbg14', 'rmbg14', 'birefnet-lite', 'rmbg14']) {
    const { png, stages } = await Promise.race([run(model), earlyExit])
    assert.deepEqual(stages, ['loading', 'inference', 'compositing'])
    const out = await sharp(png).metadata()
    assert.equal(out.format, 'png')
    assert.equal(out.hasAlpha, true)
    assert.equal(out.width, input.width)
    assert.equal(out.height, input.height)
    console.log('PASS', id, model, out.width, out.height)
  }
  worker.kill()
  await exited
  console.log('PASS worker exit')
}

app.whenReady().then(main).then(() => app.quit()).catch(error => {
  console.error(error)
  worker?.kill()
  app.exit(1)
})
