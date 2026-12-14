import { createContext, useContext } from 'react';

export interface ThemeContextValue {
  isDark: boolean;
  setDark: (dark: boolean) => void;
  toggle: () => void;
}

export const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function useAppTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return { isDark: true, setDark: () => undefined, toggle: () => undefined };
  }
  return ctx;
}
