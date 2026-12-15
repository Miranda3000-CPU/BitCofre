import { driver, DriveStep } from 'driver.js';
import 'driver.js/dist/driver.css';

export const STORAGE_TOUR_SEEN_KEY = 'bitcofre_tour_seen_v2';

type TourTab =
  | 'painel'
  | 'entries'
  | 'wallets'
  | 'buckets'
  | 'numbers'
  | 'goals'
  | 'fiscal'
  | 'settings';

export function startSpotlightTour(options?: {
  onEnsurePainel?: () => void;
  onNavigateTab?: (tab: TourTab) => void;
  onFinish?: () => void;
}) {
  options?.onEnsurePainel?.();

  window.setTimeout(() => {
    let tour: ReturnType<typeof driver>;

    const navigateAndAdvance = (tab: TourTab) => {
      options?.onNavigateTab?.(tab);
      window.setTimeout(() => tour.moveNext(), 220);
    };

    const navigateAndRetreat = (tab: TourTab) => {
      options?.onNavigateTab?.(tab);
      window.setTimeout(() => tour.movePrevious(), 220);
    };

    const candidateSteps: DriveStep[] = [
      {
        element: () => {
          const navigationMenus = Array.from(
            document.querySelectorAll<HTMLElement>('[data-tour="sidebar-nav"]')
          );
          return (
            navigationMenus.find((menu) => menu.getClientRects().length > 0) ??
            navigationMenus[0]!
          );
        },
        popover: {
          title: 'Navegação do BitCofre',
          description:
            'O menu reúne todas as áreas: Painel, Aportes, Carteiras, Colchão e baldes, Números, Metas, IR & DARF / DeCripto e Ajustes. O tour vai percorrer cada uma delas.',
          side: 'right',
          align: 'start',
        },
        onNextClick: () => navigateAndAdvance('painel'),
      },
      {
        element: '[data-tour="painel-hero"]',
        popover: {
          title: 'Painel de patrimônio',
          description:
            'Veja o patrimônio consolidado em Bitcoin, sats, reais e dólares, além da cotação e do progresso da sua meta.',
          side: 'bottom',
          align: 'center',
        },
      },
      {
        element: '[data-tour="painel-kpis"]',
        popover: {
          title: 'Indicadores da carteira',
          description:
            'Acompanhe preço médio, valorização e comparação do desempenho da carteira com o CDI.',
          side: 'bottom',
          align: 'center',
        },
      },
      {
        element: '[data-tour="painel-evolution"]',
        popover: {
          title: 'Evolução do patrimônio',
          description:
            'Compare a evolução da carteira em Bitcoin com o capital aportado e o rendimento equivalente do CDI.',
          side: 'top',
          align: 'center',
        },
      },
      {
        element: '[data-tour="header-tools"]',
        popover: {
          title: 'Ferramentas rápidas',
          description:
            'Atualize a cotação, oculte valores, alterne o tema, consulte alertas e reinicie este tour quando quiser.',
          side: 'bottom',
          align: 'end',
        },
        onNextClick: () => navigateAndAdvance('entries'),
      },
      {
        element: '[data-tour="view-entries"]',
        waitForElement: 3000,
        popover: {
          title: 'Aportes e plano DCA',
          description:
            'Registre compras e vendas, consulte o histórico, importe lançamentos por CSV e configure ou execute seu plano mensal de DCA.',
          side: 'top',
          align: 'center',
        },
        onPrevClick: () => navigateAndRetreat('painel'),
        onNextClick: () => navigateAndAdvance('wallets'),
      },
      {
        element: '[data-tour="view-wallets"]',
        waitForElement: 3000,
        popover: {
          title: 'Carteiras somente leitura',
          description:
            'Cadastre carteiras por xpub, ypub, zpub ou endereço público. O BitCofre consulta os dados on-chain sem solicitar sua seed ou assumir controle dos fundos.',
          side: 'top',
          align: 'center',
        },
        onPrevClick: () => navigateAndRetreat('entries'),
        onNextClick: () => navigateAndAdvance('buckets'),
      },
      {
        element: '[data-tour="view-buckets"]',
        waitForElement: 3000,
        popover: {
          title: 'Colchão de liquidez e baldes',
          description:
            'Controle a reserva em reais e acompanhe as faixas de queda em relação à máxima histórica. Os gatilhos ajudam no planejamento; a compra continua dependendo da sua confirmação.',
          side: 'top',
          align: 'center',
        },
        onPrevClick: () => navigateAndRetreat('wallets'),
        onNextClick: () => navigateAndAdvance('numbers'),
      },
      {
        element: '[data-tour="view-numbers"]',
        waitForElement: 3000,
        popover: {
          title: 'Números e desempenho',
          description:
            'Consulte métricas de retorno, constância dos aportes e evolução da acumulação para avaliar sua estratégia.',
          side: 'top',
          align: 'center',
        },
        onPrevClick: () => navigateAndRetreat('buckets'),
        onNextClick: () => navigateAndAdvance('goals'),
      },
      {
        element: '[data-tour="view-goals"]',
        waitForElement: 3000,
        popover: {
          title: 'Metas em Bitcoin',
          description:
            'Defina objetivos em BTC, acompanhe o progresso e escolha qual meta deve aparecer como principal no painel.',
          side: 'top',
          align: 'center',
        },
        onPrevClick: () => navigateAndRetreat('numbers'),
        onNextClick: () => navigateAndAdvance('fiscal'),
      },
      {
        element: '[data-tour="view-fiscal"]',
        waitForElement: 3000,
        popover: {
          title: 'Organização fiscal brasileira',
          description:
            'Explore os demonstrativos de IRPF, o acompanhamento de vendas e ganhos para DARF 4600 e os indicadores relacionados à DeCripto. Use os dados como apoio à conferência das suas obrigações.',
          side: 'top',
          align: 'center',
        },
        onPrevClick: () => navigateAndRetreat('goals'),
        onNextClick: () => navigateAndAdvance('settings'),
      },
      {
        element: '[data-tour="view-settings"]',
        waitForElement: 3000,
        popover: {
          title: 'Ajustes, backup e privacidade',
          description:
            'Configure parâmetros, exporte seus dados locais em JSON, restaure um backup ou limpe o espaço de trabalho. Seus dados permanecem sob seu controle no navegador.',
          side: 'top',
          align: 'center',
        },
        onPrevClick: () => navigateAndRetreat('fiscal'),
      },
    ];

    tour = driver({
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
      steps: candidateSteps,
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
  }, 180);
}
