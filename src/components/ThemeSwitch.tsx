import React from 'react';
import * as Switch from '@radix-ui/react-switch';
import { Moon, Sun } from 'lucide-react';
import { useAppTheme } from '../hooks/useAppTheme';

export function ThemeSwitch() {
  const { isDark, setDark } = useAppTheme();

  return (
    <div
      data-tour="theme-switch"
      className="inline-flex items-center gap-2 px-2.5 h-9 rounded-lg bg-slate-100 dark:bg-[#111928] border border-slate-200 dark:border-white/[0.08] shrink-0"
    >
      <Sun
        className={`w-3.5 h-3.5 transition-colors ${!isDark ? 'text-amber-500' : 'text-slate-500'}`}
        aria-hidden="true"
      />
      <Switch.Root
        checked={isDark}
        onCheckedChange={(checked) => setDark(checked)}
        aria-label={isDark ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
        className="w-8 h-4.5 rounded-full relative transition-colors bg-slate-300 data-[state=checked]:bg-[#f59e0b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b] cursor-pointer shrink-0"
      >
        <Switch.Thumb className="block w-3.5 h-3.5 rounded-full bg-white shadow-sm transition-transform duration-150 translate-x-0.5 data-[state=checked]:translate-x-[16px]" />
      </Switch.Root>
      <Moon
        className={`w-3.5 h-3.5 transition-colors ${isDark ? 'text-amber-400' : 'text-slate-400'}`}
        aria-hidden="true"
      />
    </div>
  );
}
