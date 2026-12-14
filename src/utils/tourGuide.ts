import { driver, DriveStep } from 'driver.js';
import 'driver.js/dist/driver.css';

export const STORAGE_TOUR_SEEN_KEY = 'bitcofre_tour_seen_v1';

export function startSpotlightTour(options?: {
  onEnsurePainel?: () => void;
  onFinish?: () => void;
}) {
  options?.onEnsurePainel?.();

  window.setTimeout(() => {
    const candidateSteps: DriveStep[] = [
      {
        element: '[data-tour="sidebar-nav"]',
        popover: {
          title: 'Navegação do BitCofre',
          description:
            'Controle seu Bitcoin e obrigações fiscais no Brasil: Painel, Aportes, Carteiras on-chain, Colchão e baldes, Números, Metas, IR & DARF/DeCripto e Ajustes locais.',
          side: 'right',
          align: 'start',
        },
      },
      {
        element: '[data-tour="painel-hero"]',
        popover: {
          title: 'Patrimônio em Bitcoin & Cotação ao Vivo',
          description:
            'Veja seu saldo consolidado em BTC, sats, reais e dólares, a valorização sobre o custo médio, o progresso da meta e a cotação ao vivo.',
          side: 'bottom',
          align: 'center',
        },
      },
      {
        element: '[data-tour="painel-kpis"]',
        popover: {
          title: 'Preço Médio & Comparativo com o CDI',
          description:
            'Compare seu custo médio ponderado com o valor atual e descubra quanto o mesmo capital teria rendido no CDI.',
          side: 'bottom',
          align: 'center',
        },
      },
      {
        element: '[data-tour="painel-evolution"]',
        popover: {
          title: 'Gráfico de Evolução',
          description:
            'Acompanhe sua carteira em Bitcoin frente ao capital aportado e ao rendimento acumulado no CDI.',
          side: 'top',
          align: 'center',
        },
      },
      {
        element: '[data-tour="header-tools"]',
        popover: {
          title: 'Privacidade, Tema e Alertas',
          description:
            'Oculte valores em um clique, alterne claro/escuro e receba alertas de baldes liberados, recebimentos on-chain, DARF 4600 ou DeCripto.',
          side: 'bottom',
          align: 'end',
        },
      },
    ];

    const availableSteps = candidateSteps.filter((step) => {
      if (!step.element || typeof step.element !== 'string') return true;
      return document.querySelector(step.element) !== null;
    });

    if (availableSteps.length === 0) return;

    const tour = driver({
      showProgress: true,
      animate: true,
      smoothScroll: true,
      allowClose: true,
      overlayColor: '#020617',
      overlayOpacity: 0.78,
      stagePadding: 8,
      stageRadius: 14,
      popoverClass: 'bitcofre-tour-popover',
      nextBtnText: 'Próximo',
      prevBtnText: 'Anterior',
      doneBtnText: 'Concluir',
      progressText: '{{current}} de {{total}}',
      steps: availableSteps,
      onDestroyed: () => {
        try {
          localStorage.setItem(STORAGE_TOUR_SEEN_KEY, 'true');
        } catch {
          // ignore
        }
        options?.onFinish?.();
      },
    });

    tour.drive();
  }, 140);
}
