import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ACTIONS,
  EVENTS,
  EventData,
  Joyride,
  STATUS,
  Step,
  TooltipRenderProps,
} from 'react-joyride';
import { ArrowLeft, ArrowRight, Check, Compass, X } from 'lucide-react';
import { STORAGE_TOUR_SEEN_KEY, TOUR_STEPS_META, TourTab } from '../constants/tourSteps';
import { useAppTheme } from '../hooks/useAppTheme';

function BitCofreTourTooltip({
  index,
  isLastStep,
  size,
  step,
  backProps,
  closeProps,
  primaryProps,
  skipProps,
  tooltipProps,
}: TooltipRenderProps) {
  const progressPct = size > 0 ? Math.round(((index + 1) / size) * 100) : 100;
  const sectionLabel = (step.data as { sectionLabel?: string } | undefined)?.sectionLabel || 'Guia';

  return (
    <div
      {...tooltipProps}
      className="bitcofre-joyride-card w-full sm:w-[360px] max-w-[calc(100vw-24px)] rounded-2xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#101726] text-slate-900 dark:text-slate-100 shadow-2xl p-3.5 sm:p-5"
    >
      {/* Progress Track */}
      <div className="h-1 w-full rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden mb-2.5 sm:mb-3">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{
            width: `${progressPct}%`,
            background: 'linear-gradient(90deg, #10b981 0%, #f59e0b 100%)',
          }}
        />
      </div>

      {/* Header Row */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="inline-flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold tracking-wider uppercase bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
            <Compass className="w-3 h-3" />
            {sectionLabel}
          </span>
          <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
            {index + 1} de {size}
          </span>
        </div>

        <button
          {...closeProps}
          type="button"
          aria-label="Fechar tour"
          title="Fechar tour"
          className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-slate-500 dark:text-slate-300 transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Title & Content */}
      {step.title && (
        <h3 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-snug">
          {step.title}
        </h3>
      )}
      <div className="mt-1.5 text-xs sm:text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
        {step.content}
      </div>

      {/* Actions */}
      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/[0.07] flex items-center justify-between gap-2">
        <button
          {...skipProps}
          type="button"
          className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors cursor-pointer px-1 py-1"
        >
          Pular
        </button>

        <div className="flex items-center gap-2">
          {index > 0 && (
            <button
              {...backProps}
              type="button"
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#162033] dark:hover:bg-white/[0.1] border border-slate-200 dark:border-white/[0.08] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Anterior
            </button>
          )}

          <button
            {...primaryProps}
            type="button"
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-[#f59e0b] hover:bg-[#fbbf24] text-slate-950 text-xs font-bold transition-colors cursor-pointer shadow-xs"
          >
            {isLastStep ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Concluir
              </>
            ) : (
              <>
                Próximo
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

interface BitCofreTourProps {
  run: boolean;
  stepIndex: number;
  onStepIndexChange: (index: number) => void;
  onStopTour: () => void;
  onSelectTab: (tab: TourTab) => void;
  onOpenMobileMenu: (open: boolean) => void;
}

export function BitCofreTour({
  run,
  stepIndex,
  onStepIndexChange,
  onStopTour,
  onSelectTab,
  onOpenMobileMenu,
}: BitCofreTourProps) {
  const { isDark } = useAppTheme();
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const handleChange = () => setIsDesktop(media.matches);
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    if (run) {
      document.body.classList.add('bitcofre-tour-active');
    } else {
      document.body.classList.remove('bitcofre-tour-active');
    }
    return () => {
      document.body.classList.remove('bitcofre-tour-active');
    };
  }, [run]);

  useEffect(() => {
    if (!run) return;
    if (stepIndex === 0) {
      onOpenMobileMenu(!isDesktop);
    } else {
      onOpenMobileMenu(false);
    }
  }, [run, stepIndex, isDesktop, onOpenMobileMenu]);

  const finishTour = useCallback(() => {
    try {
      localStorage.setItem(STORAGE_TOUR_SEEN_KEY, 'true');
    } catch {
      // ignore
    }
    onOpenMobileMenu(false);
    onStopTour();
  }, [onOpenMobileMenu, onStopTour]);

  const navigateToStep = useCallback(
    (nextIndex: number) => {
      if (nextIndex < 0 || nextIndex >= TOUR_STEPS_META.length) {
        finishTour();
        return;
      }

      const cfg = TOUR_STEPS_META[nextIndex];
      if (cfg.tab === 'nav') {
        onSelectTab('painel');
        onOpenMobileMenu(!isDesktop);
      } else {
        onOpenMobileMenu(false);
        onSelectTab(cfg.tab);
      }

      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          onStepIndexChange(nextIndex);
        });
      });
    },
    [finishTour, isDesktop, onOpenMobileMenu, onSelectTab, onStepIndexChange]
  );

  const steps: Step[] = useMemo(
    () =>
      TOUR_STEPS_META.map((cfg) => ({
        target: !isDesktop && cfg.mobileTarget ? cfg.mobileTarget : cfg.target,
        title: cfg.title,
        content: cfg.description,
        placement: isDesktop ? cfg.desktopPlacement : 'bottom',
        isFixed: Boolean(cfg.isFixed),
        skipScroll: Boolean(cfg.isFixed),
        data: { sectionLabel: cfg.sectionLabel },
      })),
    [isDesktop]
  );

  const handleEvent = useCallback(
    (data: EventData) => {
      if (data.status === STATUS.FINISHED || data.status === STATUS.SKIPPED) {
        finishTour();
        return;
      }

      if (data.type === EVENTS.STEP_AFTER) {
        if (data.action === ACTIONS.SKIP || data.action === ACTIONS.CLOSE) {
          finishTour();
          return;
        }
        if (data.action === ACTIONS.NEXT) {
          navigateToStep(data.index + 1);
          return;
        }
        if (data.action === ACTIONS.PREV) {
          navigateToStep(Math.max(0, data.index - 1));
        }
        return;
      }

      if (data.type === EVENTS.TARGET_NOT_FOUND) {
        const cfg = TOUR_STEPS_META[data.index];
        if (cfg) {
          if (cfg.tab === 'nav') {
            onOpenMobileMenu(!isDesktop);
          } else {
            onOpenMobileMenu(false);
            onSelectTab(cfg.tab);
          }
        }
      }
    },
    [finishTour, isDesktop, navigateToStep, onOpenMobileMenu, onSelectTab]
  );

  return (
    <Joyride
      run={run}
      stepIndex={stepIndex}
      steps={steps}
      continuous
      scrollToFirstStep={false}
      onEvent={handleEvent}
      tooltipComponent={BitCofreTourTooltip}
      floatingOptions={{
        hideArrow: !isDesktop,
      }}
      options={{
        skipBeacon: true,
        blockTargetInteraction: false,
        closeButtonAction: 'skip',
        overlayClickAction: false,
        dismissKeyAction: 'close',
        overlayColor: isDark ? 'rgba(2, 6, 23, 0.74)' : 'rgba(11, 18, 32, 0.56)',
        spotlightPadding: isDesktop ? 8 : 6,
        spotlightRadius: 14,
        scrollOffset: isDesktop ? 88 : 80,
        scrollDuration: 260,
        targetWaitTimeout: 1600,
        zIndex: 120,
        arrowColor: isDark ? '#101726' : '#ffffff',
        arrowSize: 10,
      }}
      styles={{
        spotlight: {
          stroke: '#f59e0b',
          strokeWidth: 2,
        },
        floater: {
          filter: 'drop-shadow(0 18px 32px rgba(2, 6, 23, 0.35))',
        },
      }}
    />
  );
}
