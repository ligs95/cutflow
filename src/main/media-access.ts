import { net, protocol } from 'electron'
import { pathToFileURL } from 'node:url'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { MEDIA_SCHEME } from '../shared/media'

/**
 * 自定义协议的可访问范围
 * 图片源目录与结果输出目录是仅有的两个入口，其他路径一律拒绝
 */
export interface MediaAccess {
  /** 更新当前图片目录（每次列目录时调用），结果目录随之确定 */
  setSourceRoot: (dir: string) => void
  /** 结果输出目录：与源目录同级，名称为「源目录名_result」 */
  getOutputDir: () => string
  /** 是否允许通过自定义协议读取：源图目录或结果目录内的文件 */
  isAllowed: (target: string) => boolean
  /** 是否可作为抠图源图：限定在图片目录内，避免处理结果文件 */
  isSourceFile: (target: string) => boolean
  /** 是否是本应用生成的结果文件：用于限制可读取范围 */
  isOutputFile: (target: string) => boolean
}

/** 判断 target 是否位于 root 内部，阻止 `..` 等方式越权读取其他文件 */
function isPathInside(root: string, target: string): boolean {
  const relativePath = relative(root, target)
  return relativePath !== '' && !relativePath.startsWith('..') && !isAbsolute(relativePath)
}

/**
 * 注册协议特权，必须在 app ready 之前执行
 * 否则渲染进程无法把自定义协议当作图片源加载
 */
export function registerMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: MEDIA_SCHEME,
      privileges: { standard: true, secure: true, stream: true }
    }
  ])
}

export function createMediaAccess(): MediaAccess {
  let sourceRoot: string | null = null
  let outputDir: string | null = null

  function getOutputDir(): string {
    if (!outputDir) throw new Error('当前没有打开的文件夹')
    return outputDir
  }

  function isSourceFile(target: string): boolean {
    if (!sourceRoot) return false
    return isPathInside(sourceRoot, resolve(target))
  }

  function isOutputFile(target: string): boolean {
    if (!outputDir) return false
    return isPathInside(outputDir, resolve(target))
  }

  function isAllowed(target: string): boolean {
    return isSourceFile(target) || isOutputFile(target)
  }

  return {
    setSourceRoot: (dir) => {
      sourceRoot = resolve(dir)
      // 结果直接落在源目录旁边：<原目录名>_result
      outputDir = join(dirname(sourceRoot), `${basename(sourceRoot)}_result`)
    },
    getOutputDir,
    isAllowed,
    isSourceFile,
    isOutputFile
  }
}

/** 处理自定义协议请求，必须在 app ready 之后注册 */
export function registerMediaProtocol(access: MediaAccess): void {
  protocol.handle(MEDIA_SCHEME, async (request) => {
    const rawPath = new URL(request.url).searchParams.get('path')
    if (!rawPath || !access.isAllowed(rawPath)) {
      return new Response('Forbidden', { status: 403 })
    }

    try {
      return await net.fetch(pathToFileURL(rawPath).toString())
    } catch {
      // 文件在列表读取后被删除、或没有读取权限
      return new Response('Not Found', { status: 404 })
    }
  })
}
