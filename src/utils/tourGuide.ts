import { driver, DriveStep } from 'driver.js';
import 'driver.js/dist/driver.css';

export const STORAGE_TOUR_SEEN_KEY = 'bitcofre_tour_seen_v3';

type TourTab =
  | 'painel'
  | 'entries'
  | 'wallets'
  | 'buckets'
  | 'numbers'
  | 'goals'
  | 'fiscal'
  | 'settings';

const MENU_TABS: TourTab[] = [
  'painel',
  'entries',
  'wallets',
  'buckets',
  'numbers',
  'goals',
  'fiscal',
  'settings',
];

export function startSpotlightTour(options?: {
  onEnsurePainel?: () => void;
  onNavigateTab?: (tab: TourTab) => void;
  onOpenMenu?: () => void;
  onFinish?: () => void;
}) {
  options?.onEnsurePainel?.();

  window.setTimeout(() => {
    let tour: ReturnType<typeof driver>;
    let currentMenuTab: TourTab | null = null;
    let menuNavigationEnabled = false;
    const pageStepIndexes: Record<TourTab, number> = {
      painel: 1,
      entries: 6,
      wallets: 8,
      buckets: 10,
      numbers: 12,
      goals: 14,
      fiscal: 16,
      settings: 18,
    };

    const getMenuElement = (tab: TourTab): HTMLElement | undefined => {
      const elements = Array.from(
        document.querySelectorAll<HTMLElement>(`[data-tour-tab="${tab}"]`)
      );
      return elements.find((element) => element.getClientRects().length > 0) ?? elements[0];
    };

    const navigateAndAdvance = (tab: TourTab) => {
      options?.onNavigateTab?.(tab);
      window.setTimeout(() => tour.moveNext(), 240);
    };

    const openMenuAndAdvance = () => {
      options?.onOpenMenu?.();
      window.setTimeout(() => tour.moveNext(), 240);
    };

    const navigateAndRetreat = (tab: TourTab) => {
      options?.onNavigateTab?.(tab);
      window.setTimeout(() => tour.movePrevious(), 240);
    };

    const openMenuAndRetreat = () => {
      options?.onOpenMenu?.();
      window.setTimeout(() => tour.movePrevious(), 240);
    };

    const handleMenuClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const menuButton = target.closest<HTMLElement>('[data-tour-tab]');
      const tab = menuButton?.dataset.tourTab as TourTab | undefined;
      if (!tab || !menuNavigationEnabled) return;

      // Permite escolher qualquer área diretamente pelo menu. A etapa é
      // sincronizada com a tela escolhida depois da atualização do React.
      currentMenuTab = tab;
      options?.onNavigateTab?.(tab);
      window.setTimeout(() => tour.moveTo(pageStepIndexes[tab]), 260);
    };

    const menuStep = (tab: TourTab, title: string, description: string, previousTab?: TourTab): DriveStep => ({
      element: () => getMenuElement(tab) ?? document.querySelector<HTMLElement>('[data-tour="sidebar-nav"]')!,
      popover: {
        title,
        description,
        side: 'right',
        align: 'start',
      },
      allowedElements: '[data-tour="sidebar-nav"]',
      onHighlighted: () => {
        currentMenuTab = tab;
        menuNavigationEnabled = true;
      },
      onNextClick: () => navigateAndAdvance(tab),
      ...(previousTab
        ? { onPrevClick: () => navigateAndRetreat(previousTab) }
        : {}),
    });

    const pageStep = (
      tab: TourTab,
      title: string,
      description: string,
      nextTab?: TourTab,
      previousTab?: TourTab
    ): DriveStep => ({
      element: `[data-tour="view-${tab}"]`,
      waitForElement: 3000,
      onHighlighted: () => {
        menuNavigationEnabled = false;
      },
      popover: {
        title,
        description,
        side: 'top',
        align: 'center',
      },
      ...(nextTab ? { onNextClick: openMenuAndAdvance } : {}),
      ...(previousTab ? { onPrevClick: openMenuAndRetreat } : {}),
    });

    const candidateSteps: DriveStep[] = [
      {
        element: () => {
          const menus = Array.from(
            document.querySelectorAll<HTMLElement>('[data-tour="sidebar-nav"]')
          );
          return menus.find((menu) => menu.getClientRects().length > 0) ?? menus[0]!;
        },
        allowedElements: '[data-tour="sidebar-nav"]',
        onHighlighted: () => {
          menuNavigationEnabled = true;
          currentMenuTab = null;
        },
        popover: {
          title: 'Navegação do BitCofre',
          description:
            'Escolha qualquer área diretamente neste menu. O tour acompanhará a tela que você abrir. No celular, o menu lateral também permanece navegável durante esta etapa.',
          side: 'right',
          align: 'start',
        },
        onNextClick: () => navigateAndAdvance('painel'),
      },
      pageStep(
        'painel',
        'Painel de patrimônio',
        'Veja o patrimônio consolidado em Bitcoin, sats, reais e dólares, além da cotação e do progresso da sua meta.',
        'entries'
      ),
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
        onNextClick: openMenuAndAdvance,
      },
      menuStep(
        'entries',
        'Menu: Aportes',
        'Toque em Aportes para abrir essa área. O tour também avança automaticamente pelo botão Próximo.',
        'painel'
      ),
      pageStep(
        'entries',
        'Aportes e plano DCA',
        'Registre compras e vendas, consulte o histórico, importe lançamentos por CSV e configure ou execute seu plano mensal de DCA.',
        'wallets',
        'entries'
      ),
      menuStep(
        'wallets',
        'Menu: Carteiras',
        'Selecione Carteiras no menu. O destaque acompanha a opção ativa, inclusive no menu lateral do celular.',
        'entries'
      ),
      pageStep(
        'wallets',
        'Carteiras somente leitura',
        'Cadastre carteiras por xpub, ypub, zpub ou endereço público. O BitCofre consulta os dados on-chain sem solicitar sua seed ou assumir controle dos fundos.',
        'buckets',
        'wallets'
      ),
      menuStep(
        'buckets',
        'Menu: Colchão e baldes',
        'Selecione Colchão e baldes para consultar a reserva e as faixas de preço.',
        'wallets'
      ),
      pageStep(
        'buckets',
        'Colchão de liquidez e baldes',
        'Controle a reserva em reais e acompanhe as faixas de queda em relação à máxima histórica. Os gatilhos ajudam no planejamento; a compra continua dependendo da sua confirmação.',
        'numbers',
        'buckets'
      ),
      menuStep(
        'numbers',
        'Menu: Números',
        'Selecione Números para visualizar as métricas de desempenho.',
        'buckets'
      ),
      pageStep(
        'numbers',
        'Números e desempenho',
        'Consulte métricas de retorno, constância dos aportes e evolução da acumulação para avaliar sua estratégia.',
        'goals',
        'numbers'
      ),
      menuStep(
        'goals',
        'Menu: Metas',
        'Selecione Metas para acompanhar seus objetivos em Bitcoin.',
        'numbers'
      ),
      pageStep(
        'goals',
        'Metas em Bitcoin',
        'Defina objetivos em BTC, acompanhe o progresso e escolha qual meta deve aparecer como principal no painel.',
        'fiscal',
        'goals'
      ),
      menuStep(
        'fiscal',
        'Menu: IR & DARF / DeCripto',
        'Selecione a área fiscal para consultar os demonstrativos e indicadores.',
        'goals'
      ),
      pageStep(
        'fiscal',
        'Organização fiscal brasileira',
        'Explore os demonstrativos de IRPF, o acompanhamento de vendas e ganhos para DARF 4600 e os indicadores relacionados à DeCripto. Use os dados como apoio à conferência das suas obrigações.',
        'settings',
        'fiscal'
      ),
      menuStep(
        'settings',
        'Menu: Ajustes',
        'Selecione Ajustes para acessar backup, restauração, parâmetros e privacidade.',
        'fiscal'
      ),
      pageStep(
        'settings',
        'Ajustes, backup e privacidade',
        'Configure parâmetros, exporte seus dados locais em JSON, restaure um backup ou limpe o espaço de trabalho. Seus dados permanecem sob seu controle no navegador.'
      ),
    ];

    document.addEventListener('click', handleMenuClick);

    tour = driver({
      showProgress: true,
      animate: true,
      smoothScroll: true,
      allowClose: true,
      disableActiveInteraction: false,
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
        document.removeEventListener('click', handleMenuClick);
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
