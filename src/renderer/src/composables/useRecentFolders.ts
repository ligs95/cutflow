import { ref } from 'vue'
import type { Ref } from 'vue'

const STORAGE_KEY = 'cutflow:recent-folders'
/** 列表最多保留的条数，避免界面无限增长 */
const MAX_ITEMS = 6

/** 读取并校验本地存储，数据被写坏时降级为空列表而不是崩溃 */
function loadRecentFolders(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []

    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []

    const folders = parsed.filter(
      (item): item is string => typeof item === 'string' && item.trim() !== ''
    )
    // 兼容旧数据：去重后再按上限截断
    return [...new Set(folders)].slice(0, MAX_ITEMS)
  } catch (error) {
    console.warn('[cutflow] 读取最近文件夹失败:', error)
    return []
  }
}

export interface RecentFoldersApi {
  recentFolders: Ref<string[]>
  addRecentFolder: (path: string) => void
  removeRecentFolder: (path: string) => void
  clearRecentFolders: () => void
}

export function useRecentFolders(): RecentFoldersApi {
  const recentFolders = ref<string[]>(loadRecentFolders())

  function persist(next: string[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch (error) {
      // 隐私模式或磁盘配额不足时只记录日志，不影响主流程
      console.warn('[cutflow] 保存最近文件夹失败:', error)
    }
  }

  /** 记录一次选择：已存在则提到最前，超出上限时丢弃最旧的 */
  function addRecentFolder(path: string): void {
    const next = [path, ...recentFolders.value.filter((item) => item !== path)].slice(0, MAX_ITEMS)
    recentFolders.value = next
    persist(next)
  }

  function removeRecentFolder(path: string): void {
    const next = recentFolders.value.filter((item) => item !== path)
    recentFolders.value = next
    persist(next)
  }

  function clearRecentFolders(): void {
    recentFolders.value = []
    persist([])
  }

  return { recentFolders, addRecentFolder, removeRecentFolder, clearRecentFolders }
}
