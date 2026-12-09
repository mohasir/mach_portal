import type { MenuProps, ThemeConfig } from 'antd';
import { BRAND } from '@/theme/antd';

// Denser than the app's other menus, with item text in the primary color.
export const SIDEBAR_THEME: ThemeConfig = {
  components: {
    Menu: { fontSize: 13, groupTitleFontSize: 13, itemHeight: 36, itemColor: BRAND.navy },
  },
};

export const SIDEBAR_MENU_PROPS = {
  mode: 'inline',
  inlineIndent: 12,
  theme: 'light',
  className: 'oravi-sidebar-menu border-none! bg-transparent!',
} satisfies MenuProps;
