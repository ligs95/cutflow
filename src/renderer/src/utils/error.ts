/** 去掉 IPC 包装前缀，只保留主进程抛出的原因，避免界面出现整段调用栈 */
export function toErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error) || !error.message) return fallback
  return error.message
    .replace(/^Error invoking remote method '[^']+':\s*/, '')
    .replace(/^Error:\s*/, '')
}
