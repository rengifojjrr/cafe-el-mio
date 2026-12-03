// Traducciones del área «legal». Claves: el texto en español tal como aparece en t("…").
// en: la versión en inglés. es: correcciones en español para textos que el diseño dejó en inglés
// dentro de las páginas ES (por ejemplo «Privacy Policy» → «Política de privacidad»).
// Solo textos de la interfaz: el contenido legal aprobado vive en content/policies/<lang>/<slug>.md.
import type { Dict } from './types';

const dict: Dict = {
  en: {
    'Información legal': 'Legal information',
    'Política de privacidad': 'Privacy Policy',
    'Términos del servicio': 'Terms of Service',
    'Política de cookies': 'Cookie Policy',
    'Esta política está pendiente de publicación.': 'This policy is pending publication.',
    'Para cualquier consulta sobre este tema, escríbanos a': 'For any questions on this matter, write to us at',
    // Preferencias de cookies (las cookies que el sitio pone de verdad)
    'Preferencias de cookies': 'Cookie preferences',
    'Este sitio solo usa cookies estrictamente necesarias para funcionar. No usamos cookies de analítica ni de publicidad, así que no hay ninguna cookie opcional que activar o desactivar.':
      'This site only uses cookies that are strictly necessary for it to work. We do not use analytics or advertising cookies, so there are no optional cookies to turn on or off.',
    Duración: 'Duration',
    Finalidad: 'Purpose',
    'Sesión (se borra al cerrar el navegador)': 'Session (deleted when you close the browser)',
    'Recuerda que confirmó tener 21 años o más.': 'Remembers that you confirmed you are 21 or older.',
    '30 días': '30 days',
    'Guarda su cesta.': 'Keeps your cart.',
    '1 año': '1 year',
    'Recuerda el idioma elegido.': 'Remembers your chosen language.',
    '90 días': '90 days',
    'Da acceso a su pedido desde este navegador.': 'Gives access to your order from this browser.',
  },
  es: {},
};
export default dict;
