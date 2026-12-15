import { Placement } from 'react-joyride';

export const STORAGE_TOUR_SEEN_KEY = 'bitcofre_tour_seen_v4';

export type TourTab =
  'painel' | 'entries' | 'wallets' | 'buckets' | 'numbers' | 'goals' | 'fiscal' | 'settings';

export interface TourStepMeta {
  id: string;
  tab: TourTab | 'nav';
  sectionLabel: string;
  target: string;
  mobileTarget?: string;
  title: string;
  description: string;
  desktopPlacement: Placement;
  isFixed?: boolean;
}

export const TOUR_STEPS_META: TourStepMeta[] = [
  {
    id: 'nav',
    tab: 'nav',
    sectionLabel: 'Navegação',
    target: '[data-tour="desktop-sidebar-nav"]',
    mobileTarget: '[data-tour="mobile-drawer-nav"]',
    title: 'Menu sincronizado com o tour',
    description:
      'Toque em qualquer item do menu para ir direto à seção, ou clique em Próximo para fechar o menu e focar etapa por etapa.',
    desktopPlacement: 'right-start',
    isFixed: true,
  },
  {
    id: 'painel-hero',
    tab: 'painel',
    sectionLabel: 'Painel',
    target: '[data-tour="painel-hero"]',
    title: 'Patrimônio e cotação multi-fonte',
    description:
      'Acompanhe seu saldo em BTC, sats, R$ e US$ com dólar PTAX do Banco Central e preço do Bitcoin via CoinGecko, Coinbase e Mempool.',
    desktopPlacement: 'bottom-start',
  },
  {
    id: 'painel-kpis',
    tab: 'painel',
    sectionLabel: 'Painel',
    target: '[data-tour="painel-kpis"]',
    title: 'Preço médio e comparativo CDI',
    description:
      'Compare seu preço médio ponderado, capital investido e rendimento real frente ao CDI diário oficial do Banco Central.',
    desktopPlacement: 'bottom',
  },
  {
    id: 'painel-evolution',
    tab: 'painel',
    sectionLabel: 'Painel',
    target: '[data-tour="painel-evolution"]',
    title: 'Gráfico de evolução da carteira',
    description:
      'Filtre por 1A, 2A, 4A ou Tudo para comparar sua carteira em Bitcoin contra o capital aportado e a curva acumulada do CDI.',
    desktopPlacement: 'top',
  },
  {
    id: 'header-tools',
    tab: 'painel',
    sectionLabel: 'Barra superior',
    target: '[data-tour="header-tools"]',
    title: 'Ferramentas rápidas',
    description:
      'Atualize cotações e taxas, ative o modo privacidade, alterne tema claro/escuro, veja alertas ou reinicie este tour.',
    desktopPlacement: 'bottom-end',
    isFixed: true,
  },
  {
    id: 'entries',
    tab: 'entries',
    sectionLabel: 'Aportes',
    target: '[data-tour="entries-plan"]',
    title: 'Aportes e plano mensal DCA',
    description:
      'Defina seu plano mensal, lance compras e vendas com PTAX histórica do dia, importe CSV ou exporte relatório em PDF.',
    desktopPlacement: 'bottom',
  },
  {
    id: 'wallets',
    tab: 'wallets',
    sectionLabel: 'Carteiras',
    target: '[data-tour="wallets-header"]',
    title: 'Carteiras somente leitura',
    description:
      'Conecte um endereço bc1... ou xpub/ypub/zpub para conferir saldo e recebimentos on-chain sem expor nenhuma chave privada.',
    desktopPlacement: 'bottom-start',
  },
  {
    id: 'buckets',
    tab: 'buckets',
    sectionLabel: 'Estratégia',
    target: '[data-tour="buckets-summary"]',
    title: 'Colchão e baldes de queda',
    description:
      'Organize sua reserva em reais e dispare compras automáticas nas correções (-15% a -50% da máxima histórica).',
    desktopPlacement: 'bottom',
  },
  {
    id: 'numbers',
    tab: 'numbers',
    sectionLabel: 'Números',
    target: '[data-tour="numbers-summary"]',
    title: 'Retorno e constância no DCA',
    description:
      'Veja retorno anualizado, preço médio em dólar, diferença acumulada contra o CDI oficial e sua sequência mensal de aportes.',
    desktopPlacement: 'bottom',
  },
  {
    id: 'goals',
    tab: 'goals',
    sectionLabel: 'Metas',
    target: '[data-tour="goals-summary"]',
    title: 'Metas de acumulação em BTC',
    description:
      'Estabeleça objetivos em Bitcoin, acompanhe quanto falta e estime o prazo no ritmo atual do seu plano mensal.',
    desktopPlacement: 'bottom',
  },
  {
    id: 'fiscal',
    tab: 'fiscal',
    sectionLabel: 'Fisco BR',
    target: '[data-tour="fiscal-thermometers"]',
    title: 'IR Anual, DARF 4600 & DeCripto',
    description:
      'Monitore o teto de R$ 35 mil, obrigações DeCripto / IN 1.888, exterior (Lei 14.754) e copie o texto pronto de Bens e Direitos do IRPF.',
    desktopPlacement: 'bottom',
  },
  {
    id: 'settings',
    tab: 'settings',
    sectionLabel: 'Ajustes',
    target: '[data-tour="settings-backup"]',
    title: 'Fontes BCB, backup local e privacidade',
    description:
      'Sincronize CDI, Selic, IPCA e PTAX, ajuste parâmetros e exporte seu backup JSON a qualquer momento. Seus dados nunca saem deste dispositivo.',
    desktopPlacement: 'bottom-start',
  },
];

export const TAB_FIRST_STEP_INDEX: Record<TourTab, number> = {
  painel: TOUR_STEPS_META.findIndex((s) => s.id === 'painel-hero'),
  entries: TOUR_STEPS_META.findIndex((s) => s.id === 'entries'),
  wallets: TOUR_STEPS_META.findIndex((s) => s.id === 'wallets'),
  buckets: TOUR_STEPS_META.findIndex((s) => s.id === 'buckets'),
  numbers: TOUR_STEPS_META.findIndex((s) => s.id === 'numbers'),
  goals: TOUR_STEPS_META.findIndex((s) => s.id === 'goals'),
  fiscal: TOUR_STEPS_META.findIndex((s) => s.id === 'fiscal'),
  settings: TOUR_STEPS_META.findIndex((s) => s.id === 'settings'),
};
