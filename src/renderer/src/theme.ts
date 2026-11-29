import type { GlobalThemeOverrides } from 'naive-ui'

// 与 assets/main.css 中的 --accent 系列保持一致，深浅色各一套
const ACCENT = {
  light: { base: '#3b6ef6', hover: '#2f5fe0', pressed: '#2a54c8' },
  dark: { base: '#6d92ff', hover: '#82a2ff', pressed: '#5b84ff' }
}

/**
 * 让 naive-ui 组件与本项目既有的 CSS 变量保持同一套视觉：
 * 主色、圆角、按钮高度都与手写部分对齐，切换深浅色时只换 theme，不改覆盖值。
 */
export function createThemeOverrides(isDark: boolean): GlobalThemeOverrides {
  const accent = isDark ? ACCENT.dark : ACCENT.light

  return {
    common: {
      primaryColor: accent.base,
      primaryColorHover: accent.hover,
      primaryColorPressed: accent.pressed,
      primaryColorSuppl: accent.hover,
      borderRadius: '10px',
      heightLarge: '40px'
    },
    Button: {
      fontWeight: '600',
      fontWeightStrong: '600'
    }
  }
}
