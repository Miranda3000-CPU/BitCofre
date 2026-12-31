import { BitcoinEngineResult } from '../types/bitcoin';
import { runBitcoinEngine } from './bitcoinEngine';

export type EngineBackend = 'go-wasm' | 'ts-fallback';

export type BitcoinEngineParams = Parameters<typeof runBitcoinEngine>[0];

type GoInstance = {
  importObject: WebAssembly.Imports;
  run: (instance: WebAssembly.Instance) => Promise<void> | void;
};

type BitCofreGlobalWindow = Window & {
  Go?: new () => GoInstance;
  bitcofreRunEngine?: (inputJson: string) => string;
};

const DEFAULT_WASM_URL = '/wasm/bitcofre.wasm';
const DEFAULT_EXEC_JS_URL = '/wasm/wasm_exec.js';

let activeBackend: EngineBackend = 'ts-fallback';
let initPromise: Promise<EngineBackend> | null = null;

export function getEngineBackend(): EngineBackend {
  return activeBackend;
}

export function resetGoWasmBridgeForTests(): void {
  activeBackend = 'ts-fallback';
  initPromise = null;
}

function loadClassicScript(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(false);
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      `script[data-bitcofre-wasm="${src}"]`
    );
    if (existing) {
      resolve(typeof (window as BitCofreGlobalWindow).Go === 'function');
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.dataset.bitcofreWasm = src;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

/**
 * Loads the Go WebAssembly calculation module asynchronously when present in
 * `/public/wasm/`. Never throws: falls back silently to the local TS engine.
 */
export async function initGoWasmEngine(
  wasmUrl = DEFAULT_WASM_URL,
  execJsUrl = DEFAULT_EXEC_JS_URL
): Promise<EngineBackend> {
  if (typeof window === 'undefined' || typeof WebAssembly === 'undefined') {
    activeBackend = 'ts-fallback';
    return activeBackend;
  }

  const win = window as BitCofreGlobalWindow;
  if (typeof win.bitcofreRunEngine === 'function') {
    activeBackend = 'go-wasm';
    return activeBackend;
  }

  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const wasmRes = await fetch(wasmUrl, { method: 'GET' });
      const contentType = wasmRes.headers.get('content-type') || '';
      if (!wasmRes.ok || contentType.includes('text/html')) {
        activeBackend = 'ts-fallback';
        return activeBackend;
      }

      if (typeof win.Go !== 'function') {
        const scriptLoaded = await loadClassicScript(execJsUrl);
        if (!scriptLoaded || typeof win.Go !== 'function') {
          activeBackend = 'ts-fallback';
          return activeBackend;
        }
      }

      const go = new win.Go();
      const buffer = await wasmRes.arrayBuffer();
      const { instance } = await WebAssembly.instantiate(buffer, go.importObject);
      void go.run(instance);

      if (typeof win.bitcofreRunEngine === 'function') {
        activeBackend = 'go-wasm';
      } else {
        activeBackend = 'ts-fallback';
      }
    } catch {
      activeBackend = 'ts-fallback';
    }
    return activeBackend;
  })();

  return initPromise;
}

/**
 * Executes the Bitcoin & fiscal engine using Go WebAssembly when loaded,
 * falling back transparently to the pure TypeScript engine otherwise.
 */
export function runBitcoinEngineWithBridge(
  params: BitcoinEngineParams,
  preferredBackend: EngineBackend = activeBackend
): {
  result: BitcoinEngineResult;
  backend: EngineBackend;
} {
  if (preferredBackend === 'go-wasm' && typeof window !== 'undefined') {
    const win = window as BitCofreGlobalWindow;
    if (activeBackend === 'go-wasm' && typeof win.bitcofreRunEngine === 'function') {
      try {
        const todayIso = new Date().toISOString().slice(0, 10);
        const rawOut = win.bitcofreRunEngine(JSON.stringify({ ...params, todayIso }));
        const parsed = JSON.parse(rawOut) as BitcoinEngineResult & { error?: string };
        if (!parsed.error && typeof parsed.currentBtc === 'number') {
          return { result: parsed, backend: 'go-wasm' };
        }
      } catch {
        // Silent fallback to local TypeScript engine if WASM throws
      }
    }
  }

  return {
    result: runBitcoinEngine(params),
    backend: 'ts-fallback',
  };
}
