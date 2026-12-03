// Temas del formulario de contacto que acepta la página por ?topic= (enlaces desde fichas, mayoristas,
// pedidos…). Módulo neutro: lo usan la página (servidor) y las vistas (navegador).
export const QUERY_TOPICS = ['producto', 'cuenta-mayorista', 'personalizacion', 'pedido', 'general'] as const;
export type QueryTopic = (typeof QUERY_TOPICS)[number];

export interface ContactPrefill {
  topic: QueryTopic | '';
  sku: string;
}

export function isQueryTopic(v: string): v is QueryTopic {
  return (QUERY_TOPICS as readonly string[]).includes(v);
}
