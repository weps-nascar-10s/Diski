export type MenuPosition = 'left' | 'right' | 'bottom';

export const MENU_POSITION_OPTIONS: { value: MenuPosition; label: string }[] = [
  { value: 'left', label: '왼쪽 위' },
  { value: 'right', label: '오른쪽 위' },
  { value: 'bottom', label: '아래 중앙' },
];

const MENU_POSITION_KEY = 'diski.menuPosition';

export function loadMenuPosition(): MenuPosition {
  try {
    const value = localStorage.getItem(MENU_POSITION_KEY);
    return value === 'right' || value === 'bottom' ? value : 'left';
  } catch {
    return 'left';
  }
}

export function saveMenuPosition(value: MenuPosition): void {
  try {
    localStorage.setItem(MENU_POSITION_KEY, value);
  } catch {
    // 저장이 막힌 브라우저에서는 이번 화면에서만 적용합니다.
  }
}
