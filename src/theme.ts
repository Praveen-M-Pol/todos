import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

// Display preference only, so it lives in the browser (localStorage),
// not in todos.json. index.html reads the same key before the page draws,
// so there's no flash of the wrong theme on load.
const STORAGE_KEY = 'theme';
const THEME_COLORS: Record<Theme, string> = { light: '#6366f1', dark: '#14142a' };

const media = () => window.matchMedia('(prefers-color-scheme: dark)');

function savedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null; // storage can be blocked (e.g. some private modes)
  }
}

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
}

/**
 * Current theme plus a toggle. Follows the device setting until the user
 * picks one with the toggle; after that their choice is remembered.
 */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(
    () => savedTheme() ?? (media().matches ? 'dark' : 'light')
  );

  useEffect(() => applyTheme(theme), [theme]);

  // While the user hasn't chosen, keep following the device setting.
  useEffect(() => {
    const mq = media();
    const onChange = (e: MediaQueryListEvent) => {
      if (!savedTheme()) setTheme(e.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  function toggleTheme() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* still switch for this visit even if it can't be saved */
    }
    // Animate the colour change briefly, without slowing down normal interactions.
    const root = document.documentElement;
    root.classList.add('theme-switching');
    window.setTimeout(() => root.classList.remove('theme-switching'), 350);
    setTheme(next);
  }

  return { theme, toggleTheme };
}
