// Traducciones del área «common». Claves: el texto en español tal como aparece en t("…").
// en: la versión en inglés. es: correcciones en español para textos que el diseño dejó en inglés
// dentro de las páginas ES (por ejemplo «Privacy Policy» → «Política de privacidad»).
// Aquí: marca, navegación y pie compartidos (cabecera de la pantalla 07 y páginas derivadas), mensajes
// de error de src/components/shared.tsx y la página 404.
import type { Dict } from './types';

const dict: Dict = {
  en: {
    // Marca y selector de idioma
    'Tobacco National Company': 'Tobacco National Company',
    'ES / EN': 'ES / EN',
    ES: 'ES',
    EN: 'EN',
    'Cambiar idioma': 'Change language',
    // Navegación (textos que el diseño dejó en inglés: la clave es la del diseño)
    Catalog: 'Catalog',
    Brands: 'Brands',
    Wholesale: 'Wholesale',
    Company: 'Company',
    Contact: 'Contact',
    Account: 'Account',
    Search: 'Search',
    search: 'Search',
    'Shopping Cart': 'Shopping cart',
    shopping_cart: 'Shopping cart',
    'Primary Navigation': 'Primary navigation',
    'Footer Navigation': 'Footer navigation',
    'Open navigation menu': 'Open navigation menu',
    'Close navigation menu': 'Close navigation menu',
    'Mobile Navigation Drawer': 'Navigation menu',
    'Drawer Navigation': 'Menu navigation',
    'B2B Wholesale Catalog': 'B2B Wholesale Catalog',
    'Wholesale Application': 'Wholesale Application',
    'Privacy Policy': 'Privacy Policy',
    'Terms of Service': 'Terms of Service',
    'Cookie Policy': 'Cookie Policy',
    'Phone & Email Support': 'Phone & Email Support',
    // Entrada del equipo a la app de gestión (pie de todas las páginas)
    'Acceso del equipo': 'Team access',
    // Datos de contacto y campos comunes
    Contacto: 'Contact',
    Empresa: 'Company',
    Teléfono: 'Phone',
    'Correo Electrónico': 'Email',
    'Correo electrónico': 'Email',
    'compras@empresa.com': 'purchasing@company.com',
    // Errores de campo por defecto (src/components/shared.tsx → fieldErrorText)
    'Este campo es obligatorio.': 'This field is required.',
    'Introduce un correo electrónico válido (ej. compras@empresa.com).': 'Enter a valid email address (e.g. purchasing@company.com).',
    'El texto es demasiado largo.': 'The text is too long.',
    'Por ahora no enviamos a ese estado.': 'We do not ship to that state yet.',
    'Revisa este dato.': 'Please check this field.',
    // 404
    'Error 404': 'Error 404',
    'Página no encontrada': 'Page not found',
    'La página que busca no existe o cambió de dirección. Puede seguir desde el catálogo o volver al inicio.':
      'The page you are looking for does not exist or has moved. You can continue from the catalog or go back to the home page.',
    'Ir al catálogo': 'Go to the catalog',
    'Volver al inicio': 'Back to home',
  },
  es: {
    Catalog: 'Catálogo',
    Brands: 'Marcas',
    Wholesale: 'Mayoristas',
    Company: 'Empresa',
    Contact: 'Contacto',
    Account: 'Cuenta',
    Search: 'Buscar',
    search: 'Buscar',
    'Shopping Cart': 'Cesta',
    shopping_cart: 'Cesta',
    'Primary Navigation': 'Navegación principal',
    'Footer Navigation': 'Navegación del pie de página',
    'Open navigation menu': 'Abrir menú de navegación',
    'Close navigation menu': 'Cerrar menú de navegación',
    'Mobile Navigation Drawer': 'Menú de navegación',
    'Drawer Navigation': 'Navegación del menú',
    'B2B Wholesale Catalog': 'Catálogo mayorista B2B',
    'Wholesale Application': 'Solicitud mayorista',
    'Privacy Policy': 'Política de privacidad',
    'Terms of Service': 'Términos del servicio',
    'Cookie Policy': 'Política de cookies',
    'Phone & Email Support': 'Atención por teléfono y correo',
  },
};
export default dict;
