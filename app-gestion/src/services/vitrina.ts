// La vitrina del Inicio de Administración: lo que más se vendió en 30 días y cuánto queda.
import { vigente } from '../domain/invoices';
import { type FilaVitrina, armarVitrina } from '../domain/vitrina';
import { addDays } from '../lib/time';
import { type Ctx, getSettings, guard } from './context';
import { loadInventory, stockLines } from './inventory';

const DIAS = 30;

export async function vitrina(ctx: Ctx): Promise<FilaVitrina[]> {
  guard(ctx, 'reports.read');
  guard(ctx, 'inventory.read');
  const [snap, settings, reports, invoices] = await Promise.all([loadInventory(ctx), getSettings(ctx), ctx.repo.salesReports.all(), ctx.repo.invoices.all()]);
  const now = ctx.now();
  const desde = addDays(now, -DIAS);
  const vendidos = new Map<string, number>();
  const sumar = (lines: readonly { productId: string; qty: number }[]) => {
    for (const l of lines) vendidos.set(l.productId, (vendidos.get(l.productId) ?? 0) + l.qty);
  };
  for (const r of reports) if (r.at >= desde) sumar(r.lines);
  for (const i of invoices) if (i.issuedAt >= desde && vigente(i)) sumar(i.lines);
  const quedan = new Map([...stockLines(snap, now, settings.expiryWarningDays)].map(([id, l]) => [id, l.available]));
  return armarVitrina({ productos: snap.products, quedan, vendidos, dias: DIAS });
}
