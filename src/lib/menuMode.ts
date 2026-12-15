export type Platform = 'native' | 'electron' | 'web';

export type MenuMode = 'sidebar' | 'topbar' | 'hover' | 'bottom' | 'drawer' | 'dial';

export interface MenuModeOption {
  value: MenuMode;
  label: string;
  hint: string;
}

/** 플랫폼마다 고를 수 있는 메뉴 접근 방식. */
export const MENU_MODE_OPTIONS: Record<Platform, MenuModeOption[]> = {
  native: [
    {
      value: 'bottom',
      label: '하단 탭 + 더보기',
      hint: '아래에 주요 탭 5개를 두고, 나머지 메뉴는 더보기로 엽니다.',
    },
    {
      value: 'dial',
      label: '오른쪽 다이얼 드래그',
      hint: '화면 오른쪽 가장자리를 위아래로 드래그해 탭을 넘깁니다. 한 번 누르면 전체 메뉴가 열립니다.',
    },
    {
      value: 'drawer',
      label: '왼쪽 위 메뉴 버튼',
      hint: '왼쪽 위 메뉴 버튼을 누르면 메뉴가 왼쪽에서 나옵니다.',
    },
  ],
  electron: [
    {
      value: 'topbar',
      label: '위쪽 탭 바',
      hint: '머리글 아래 탭 줄에서 모든 메뉴를 고릅니다.',
    },
    {
      value: 'sidebar',
      label: '왼쪽 사이드바',
      hint: '창 왼쪽에 메뉴를 세로로 둡니다.',
    },
  ],
  web: [
    {
      value: 'topbar',
      label: '위쪽 탭 바',
      hint: '머리글 아래 탭 줄에서 모든 메뉴를 고릅니다.',
    },
    {
      value: 'hover',
      label: '마우스 올리면 펼쳐지는 메뉴',
      hint: '위쪽 주요 탭에 마우스를 올리면 전체 메뉴가 아래로 내려옵니다.',
    },
    {
      value: 'sidebar',
      label: '왼쪽 사이드바',
      hint: '왼쪽에 메뉴를 세로로 둡니다. 좁은 화면에서는 왼쪽 위 메뉴 버튼으로 엽니다.',
    },
  ],
};

export const DEFAULT_MENU_MODE: Record<Platform, MenuMode> = {
  native: 'bottom',
  electron: 'topbar',
  web: 'topbar',
};

const MENU_MODE_KEY = 'diski.menuAccess.v1';

export function detectPlatform(): Platform {
  const value = document.documentElement.dataset.platform;
  return value === 'native' || value === 'electron' ? value : 'web';
}

export function loadMenuMode(platform: Platform): MenuMode {
  try {
    const raw = localStorage.getItem(MENU_MODE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<Platform, string>>;
      const value = parsed?.[platform];
      if (typeof value === 'string' && MENU_MODE_OPTIONS[platform].some((option) => option.value === value)) {
        return value as MenuMode;
      }
    }
  } catch {
    // 저장이 막힌 브라우저에서는 기본값을 씁니다.
  }
  return DEFAULT_MENU_MODE[platform];
}

export function saveMenuMode(platform: Platform, mode: MenuMode): void {
  try {
    let store: Partial<Record<Platform, string>> = {};
    try {
      const raw = localStorage.getItem(MENU_MODE_KEY);
      store = raw ? (JSON.parse(raw) as Partial<Record<Platform, string>>) : {};
    } catch {
      store = {};
    }
    store[platform] = mode;
    localStorage.setItem(MENU_MODE_KEY, JSON.stringify(store));
  } catch {
    // 저장이 막힌 브라우저에서는 이번 화면에서만 동작합니다.
  }
}
