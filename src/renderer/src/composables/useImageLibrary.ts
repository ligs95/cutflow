import { ref } from 'vue'
import type { Ref } from 'vue'
import type { ImageFile } from '../../../shared/media'
import { toErrorMessage } from '../utils/error'

export interface UseImageLibraryApi {
  images: Ref<ImageFile[]>
  isLoading: Ref<boolean>
  loadError: Ref<string>
  /** 读取指定目录的图片列表 */
  load: (path: string) => Promise<void>
  /** 重新读取上一次加载的目录 */
  reload: () => void
  /** 清空列表状态（返回选择页时调用） */
  reset: () => void
}

export function useImageLibrary(): UseImageLibraryApi {
  const images = ref<ImageFile[]>([])
  const isLoading = ref(false)
  const loadError = ref('')
  const currentPath = ref('')

  async function load(path: string): Promise<void> {
    if (!path) return

    currentPath.value = path
    isLoading.value = true
    loadError.value = ''

    try {
      if (typeof window.api?.listImages !== 'function') {
        throw new Error('preload 未就绪，无法读取图片')
      }

      images.value = await window.api.listImages(path)
    } catch (error) {
      images.value = []
      loadError.value = toErrorMessage(error, '读取图片失败，请重试')
      console.error('[cutflow] 读取图片失败:', error)
    } finally {
      isLoading.value = false
    }
  }

  function reload(): void {
    void load(currentPath.value)
  }

  function reset(): void {
    images.value = []
    loadError.value = ''
    currentPath.value = ''
  }

  return { images, isLoading, loadError, load, reload, reset }
}
