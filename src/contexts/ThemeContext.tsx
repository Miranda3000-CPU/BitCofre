import React, { useEffect } from 'react';
import { useDarkMode } from 'usehooks-ts';
import { ThemeContext } from '../hooks/useAppTheme';

export function BitCofreThemeProvider({ children }: { children: React.ReactNode }) {
  const { isDarkMode, set, toggle } = useDarkMode({
    defaultValue: true,
    localStorageKey: 'bitcofre_dark_mode_v1',
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(isDarkMode ? 'dark' : 'light');
    root.style.colorScheme = isDarkMode ? 'dark' : 'light';
  }, [isDarkMode]);

  return (
    <ThemeContext.Provider value={{ isDark: isDarkMode, setDark: set, toggle }}>
      {children}
    </ThemeContext.Provider>
  );
}
