// Une los diccionarios de cada área. Clave: el texto en español tal como aparece en t("…").
import account from './account';
import brands from './brands';
import cart from './cart';
import catalog from './catalog';
import checkout from './checkout';
import common from './common';
import company from './company';
import gate from './gate';
import home from './home';
import legal from './legal';
import product from './product';
import wholesale from './wholesale';

const AREAS = [common, gate, home, catalog, product, brands, wholesale, company, cart, checkout, account, legal];

/** Español → inglés. */
export const EN: Record<string, string> = Object.assign({}, ...AREAS.map((a) => a.en));
/** Correcciones en las páginas ES de textos que el diseño dejó en inglés. */
export const ES_FIX: Record<string, string> = Object.assign({}, ...AREAS.map((a) => a.es));
