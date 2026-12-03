import { expect, type APIRequestContext, type BrowserContext, type Locator, type Page, type TestInfo } from '@playwright/test';

export const BASE = 'http://localhost:3300';

export const isMobile = (info: TestInfo) => info.project.name === 'movil';

/** Árbol visible de la página: el diseño móvil o el de escritorio (ambos se renderizan; uno está oculto). */
export function view(page: Page, info: TestInfo): Locator {
  return page.locator(`[data-layout="${isMobile(info) ? 'mobile' : 'desktop'}"]`);
}

/** Confirma la mayoría de edad para la sesión del navegador (cookie de sesión, igual que el formulario). */
export async function passGate(context: BrowserContext) {
  await context.addCookies([{ name: 'tnc_age', value: 'yes', url: BASE, sameSite: 'Lax' }]);
}

export interface DevState {
  inbox: { to: string; subject: string; text: string; dedupeKey: string; file: string }[];
  outbox: { dedupe_key: string; channel: string; request_ref: string | null; order_ref: string | null; status: string; attempts: number }[];
  requests: { ref: string; kind: string; sku: string | null; status: string; payload: string }[];
  orders: { ref: string; idempotency_key: string; env: string; status: string; units: number; total_cents: number; payment_attempts: number; lines: string }[];
  paymentEvents: { provider: string; event_id: string; order_ref: string; type: string }[];
}

/** Estado del servidor de pruebas (bandeja local, cola, solicitudes y pedidos guardados). */
export async function devState(request: APIRequestContext): Promise<DevState> {
  const r = await request.get(`${BASE}/api/dev/inbox`);
  expect(r.ok()).toBeTruthy();
  return r.json();
}

export async function setMailDown(request: APIRequestContext, down: boolean) {
  const r = await request.post(`${BASE}/api/dev/mail`, { data: { down }, headers: { origin: BASE } });
  expect(r.ok()).toBeTruthy();
}

export async function retryOutbox(request: APIRequestContext) {
  const r = await request.post(`${BASE}/api/outbox/retry`, { headers: { origin: BASE } });
  expect(r.ok()).toBeTruthy();
  return r.json();
}

/** Recursos rotos: cualquier respuesta 4xx/5xx de la propia web o petición a un dominio externo. */
export function watchResources(page: Page) {
  const broken: string[] = [];
  const external: string[] = [];
  page.on('response', (res) => {
    const u = res.url();
    if (u.startsWith(BASE) && res.status() >= 400 && !u.includes('/api/')) broken.push(`${res.status()} ${u}`);
  });
  page.on('request', (req) => {
    const u = req.url();
    if (!u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:')) external.push(u);
  });
  page.on('requestfailed', (req) => {
    const u = req.url();
    if (u.startsWith(BASE) && !/net::ERR_ABORTED/.test(req.failure()?.errorText ?? '')) broken.push(`failed ${u}`);
  });
  return { broken, external };
}
