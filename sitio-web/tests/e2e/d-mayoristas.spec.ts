// D. En móvil: correo inválido en Mayoristas → error del diseño → corregir → una única solicitud.
// Repetir con el correo de avisos caído → «registrada» → recuperar → «notificada» con un solo aviso.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { devState, passGate, retryOutbox, setMailDown, view } from './helpers';

test.beforeEach(async ({ context }, info) => {
  test.skip(info.project.name !== 'movil', 'El flujo D es de móvil.');
  await passGate(context);
});

async function fill(v: Locator, company: string, email: string) {
  await v.locator('#m-name').fill('Ana Prueba');
  await v.locator('#m-company').fill(company);
  await v.locator('#m-businessType').selectOption({ index: 1 });
  await v.locator('#m-email').fill(email);
  await v.locator('#m-region').fill('Florida, Estados Unidos');
  await v.locator('label:has(input[name="interest"][value="mazos"])').click();
  await expect(v.locator('input[name="interest"][value="mazos"]')).toBeChecked();
  await v.locator('#m-message').fill('Interés en mazos para dos locales.');
}

async function submit(page: Page, v: Locator): Promise<string> {
  await v.locator('#m-wholesale-form button[type="submit"]').click();
  await expect(v.getByTestId('wholesale-success')).toBeVisible();
  return (await v.getByTestId('request-ref').textContent())!.trim();
}

test('D · correo inválido → error → corregir → una sola solicitud notificada', async ({ page, request }, info) => {
  await page.goto('/es/mayoristas');
  const v = view(page, info);
  await expect(v.locator('#m-phone')).not.toHaveAttribute('required', /.*/); // teléfono opcional
  await fill(v, 'Tienda Prueba D1', 'compras@@ejemplo');
  await v.locator('#m-email').blur();
  await expect(v.locator('#m-email')).toHaveAttribute('aria-invalid', 'true');
  await v.locator('#m-wholesale-form button[type="submit"]').click();
  await expect(v.getByTestId('wholesale-success')).toHaveCount(0);
  const before = (await devState(request)).requests.length;

  await v.locator('#m-email').fill('compras@example.com');
  await expect(v.locator('#m-email')).not.toHaveAttribute('aria-invalid', 'true');
  const ref = await submit(page, v);
  await expect(v.getByTestId('wholesale-success')).toContainText('Solicitud recibida');
  const s = await devState(request);
  expect(s.requests.length).toBe(before + 1);
  const mine = s.requests.filter((r) => r.ref === ref);
  expect(mine).toHaveLength(1);
  expect(mine[0]!.kind).toBe('wholesale');
  expect(mine[0]!.status).toBe('notified');
  expect(s.inbox.filter((m) => m.text.includes(ref))).toHaveLength(1);
});

test('D · aviso caído: queda «registrada», se recupera sin duplicar', async ({ page, request }, info) => {
  await setMailDown(request, true);
  try {
    await page.goto('/es/mayoristas');
    const v = view(page, info);
    await fill(v, 'Tienda Prueba D2', 'gerencia@example.com');
    const ref = await submit(page, v);
    await expect(v.getByTestId('wholesale-success')).toContainText('Solicitud registrada');
    let s = await devState(request);
    expect(s.requests.find((r) => r.ref === ref)!.status).toBe('registered');
    expect(s.inbox.filter((m) => m.text.includes(ref))).toHaveLength(0);

    // Un formulario nuevo abre vacío.
    await v.getByRole('button', { name: /Enviar otra solicitud/ }).click();
    await expect(v.locator('#m-email')).toHaveValue('');
    await expect(v.locator('#m-company')).toHaveValue('');

    await setMailDown(request, false);
    await retryOutbox(request);
    await retryOutbox(request); // un segundo reintento no reenvía
    s = await devState(request);
    expect(s.requests.find((r) => r.ref === ref)!.status).toBe('notified');
    expect(s.inbox.filter((m) => m.text.includes(ref))).toHaveLength(1);
    expect(s.requests.filter((r) => r.ref === ref)).toHaveLength(1);
  } finally {
    await setMailDown(request, false);
  }
});
