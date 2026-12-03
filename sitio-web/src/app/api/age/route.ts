// Acceso 21+ (formulario nativo, funciona sin JavaScript y con teclado). «Sí» recuerda la confirmación
// en esta sesión del navegador (cookie de sesión) y vuelve a la ruta interna pedida; «No» deja el estado
// neutral sin catálogo durante la sesión. Una sesión nueva vuelve a preguntar.
import { NextResponse } from 'next/server';
import { safeNext, href } from '@/lib/paths';
import { cookieBase, isLangParam, sameOrigin } from '@/server/http';

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new NextResponse('Forbidden', { status: 403 });
  const form = await req.formData();
  const lang = isLangParam(form.get('lang')) ? (form.get('lang') as 'es' | 'en') : 'es';
  const answer = form.get('answer');
  const next = safeNext(String(form.get('next') ?? ''), lang);
  const yes = answer === 'yes';
  const to = yes ? next : `${href(lang, 'access')}?denied=1`;
  const res = NextResponse.redirect(new URL(to, req.url), 303);
  // Sin maxAge: cookie de sesión.
  res.cookies.set('tnc_age', yes ? 'yes' : 'no', cookieBase);
  return res;
}
