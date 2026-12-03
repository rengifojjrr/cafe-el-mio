// Traducciones del área «checkout» (compra, pago de prueba y pedido). Claves: el texto en español tal
// como aparece en t("…"). en: la versión en inglés. es: correcciones en español para textos que el
// diseño dejó en inglés dentro de las páginas ES (por ejemplo «Privacy Policy» → «Política de privacidad»).
import type { Dict } from './types';

const dict: Dict = {
  en: {
    // Piezas comunes con la cesta.
    'Tobacco National Company': 'Tobacco National Company',
    Cesta: 'Cart',
    Catálogo: 'Catalog',
    'Seguir explorando': 'Keep browsing',
    'Volver al catálogo': 'Back to catalog',
    'Su cesta está vacía': 'Your cart is empty',
    'Explore el catálogo y añada las referencias que desee para preparar su pedido.': 'Browse the catalog and add the items you want to prepare your order.',
    Producto: 'Product',
    'Precio Unit.': 'Unit price',
    Cantidad: 'Quantity',
    Total: 'Total',
    'Total:': 'Total:',
    'Resumen del pedido': 'Order summary',
    'Resumen del Pedido': 'Order Summary',
    'Resumen de Compra': 'Purchase Summary',
    USD: 'USD',
    Qty: 'Qty',
    'Despacho directo desde Doral, FL': 'Shipped directly from Doral, FL',
    '(Opcional)': '(Optional)',
    'Los campos marcados con': 'Fields marked with',
    'son obligatorios.': 'are required.',
    Teléfono: 'Phone',
    '+1 (000) 000-0000': '+1 (000) 000-0000',
    '+1 (305) 555-0192': '+1 (305) 555-0192',

    // Compra: pasos y avisos.
    Compra: 'Checkout',
    'Paso 1 de 3 · Contacto y entrega': 'Step 1 of 3 · Contact and delivery',
    'Paso 2 de 3 · Revisión': 'Step 2 of 3 · Review',
    'Paso 3 de 3 · Pago': 'Step 3 of 3 · Payment',
    'Paso 1 de 3': 'Step 1 of 3',
    'Paso 2 de 3': 'Step 2 of 3',
    'Paso 3 de 3': 'Step 3 of 3',
    'Volver a la cesta': 'Back to cart',
    'MODO DE PRUEBA — no se cobra nada': 'TEST MODE — nothing is charged',
    'El pago se simula en el entorno de prueba: no se usa ninguna tarjeta ni se mueve dinero real.':
      'Payment is simulated in the test environment: no card is used and no real money moves.',
    'El pago en línea no está disponible en este momento.': 'Online payment is not available right now.',
    'Su cesta y sus datos se conservan. Puede enviarnos el pedido como consulta y nuestro equipo le responderá.':
      'Your cart and details are kept. You can send us the order as an inquiry and our team will reply.',
    'Consultar el pedido': 'Ask about the order',
    'El precio de su pedido cambió.': 'The price of your order changed.',
    'Nuevo total: {total}. Revise el resumen y confirme de nuevo.': 'New total: {total}. Review the summary and confirm again.',
    'Algunas referencias ya no están disponibles:': 'Some items are no longer available:',
    'Revisar la cesta': 'Review the cart',
    'Su cesta está vacía.': 'Your cart is empty.',
    'No pudimos completar la operación. Inténtelo de nuevo; no se creará un pedido duplicado.':
      'We could not complete the operation. Please try again; no duplicate order will be created.',

    // Compra: formulario.
    'Contacto y entrega': 'Contact and delivery',
    'Revisión del pedido': 'Order review',
    'Datos del comprador': 'Buyer details',
    'Nombre completo': 'Full name',
    'Correo electrónico': 'Email',
    'Dirección de entrega': 'Delivery address',
    Dirección: 'Address',
    'Calle y número': 'Street and number',
    'Apartamento, suite, etc.': 'Apartment, suite, etc.',
    Ciudad: 'City',
    Estado: 'State',
    'Seleccione un estado': 'Select a state',
    Seleccione: 'Select',
    'Código postal': 'ZIP code',
    'Ej. 33172': 'E.g. 33172',
    'Por ahora enviamos a: {states}.': 'For now we ship to: {states}.',
    Edad: 'Age',
    'Fecha de nacimiento': 'Date of birth',
    'Confirmo que tengo {age} años o más.': 'I confirm that I am {age} years of age or older.',
    'Comprobando…': 'Checking…',
    'Continuar a la revisión': 'Continue to review',

    // Compra: revisión y resumen.
    Entrega: 'Delivery',
    'Editar datos': 'Edit details',
    'Subtotal ({n})': 'Subtotal ({n})',
    Envío: 'Shipping',
    'Verificamos la edad y el destino antes de confirmar. El importe final lo calcula el servidor con los precios vigentes.':
      'We verify age and destination before confirming. The final amount is calculated by the server with current prices.',
    'Al confirmar, el pedido se registra y pasa al entorno de pago de prueba. No se cobra nada.':
      'When you confirm, the order is registered and goes to the test payment environment. Nothing is charged.',
    'Al confirmar, el pedido se registra y pasa al pago seguro.': 'When you confirm, the order is registered and goes to secure payment.',
    'Confirmando…': 'Confirming…',
    'Confirmar con el nuevo total': 'Confirm with the new total',
    'Confirmar y pagar': 'Confirm and pay',
    'Confirmar pedido': 'Confirm order',
    'No se cobra nada en línea. Al confirmar, el pedido queda registrado y nuestro equipo le contacta para confirmar la entrega y la forma de pago.':
      'Nothing is charged online. When you confirm, the order is registered and our team contacts you to confirm delivery and payment method.',

    // Compra: errores de campo.
    'Por ahora no enviamos a ese estado.': 'We do not ship to that state yet.',
    'La compra requiere tener {age} años o más.': 'You must be {age} or older to purchase.',
    'El texto es demasiado largo.': 'The text is too long.',
    'Debe confirmar que tiene {age} años o más.': 'You must confirm that you are {age} or older.',
    'Seleccione un estado.': 'Select a state.',
    'Este campo es obligatorio.': 'This field is required.',
    'Ingrese un correo electrónico válido (ej. nombre@correo.com).': 'Enter a valid email address (e.g. name@email.com).',
    'Ingrese un teléfono válido (ej. +1 305 555 0192).': 'Enter a valid phone number (e.g. +1 305 555 0192).',
    'Ingrese un código postal válido (5 dígitos).': 'Enter a valid ZIP code (5 digits).',
    'Ingrese una fecha de nacimiento válida.': 'Enter a valid date of birth.',
    'Revise este dato.': 'Please check this field.',

    // Pago de prueba.
    'Pago de prueba': 'Test payment',
    'Entorno de pago de prueba — no se cobra dinero real': 'Test payment environment — no real money is charged',
    Pedido: 'Order',
    'Elija el resultado que devolverá la pasarela de prueba:': 'Choose the result the test gateway will return:',
    'Aprobar el pago de prueba': 'Approve the test payment',
    'Rechazar el pago de prueba': 'Decline the test payment',
    'Este pedido ya está pagado.': 'This order is already paid.',
    'Este intento de pago ya se cerró.': 'This payment attempt is already closed.',
    'Ver el pedido': 'View the order',

    // Pedido.
    'Artículos del pedido': 'Order items',
    'Estado del pedido': 'Order status',
    Impuestos: 'Taxes',
    Pagado: 'Paid',
    'Pago rechazado': 'Payment declined',
    Cancelado: 'Cancelled',
    'Pendiente de pago': 'Pending payment',
    'PEDIDO DE PRUEBA — no se cobró dinero real': 'TEST ORDER — no real money was charged',
    'Su pedido se conserva. Puede reintentar más tarde o consultarlo con nuestro equipo.': 'Your order is kept. You can try again later or ask our team about it.',
    'Pago confirmado. Gracias por su compra; la confirmación se envía a {email}.': 'Payment confirmed. Thank you for your purchase; the confirmation is sent to {email}.',
    'El pago fue rechazado. Puede reintentarlo: se usa este mismo pedido, no se crea otro.':
      'The payment was declined. You can try again: the same order is used, no new one is created.',
    'Este pedido fue cancelado.': 'This order was cancelled.',
    'Su pedido está registrado y pendiente de pago.': 'Your order is registered and pending payment.',
    'Reintentar el pago': 'Retry payment',
    'Continuar al pago': 'Continue to payment',
    'Pedido recibido · por confirmar': 'Order received · to be confirmed',
    'No se cobró nada en línea. Nuestro equipo le contactará en {email} para confirmar la entrega y la forma de pago.':
      'Nothing was charged online. Our team will contact you at {email} to confirm delivery and payment method.',
    'Pedido confirmado': 'Order confirmed',
    'Nuestro equipo confirmó su pedido y está coordinando la entrega y el pago con usted.':
      'Our team confirmed your order and is arranging delivery and payment with you.',
    'Pedido entregado': 'Order delivered',
    'Este pedido figura como entregado. Gracias por su compra.': 'This order is marked as delivered. Thank you for your purchase.',
    'Pedido cancelado': 'Order cancelled',
    'Este pedido fue cancelado. Si cree que es un error, consúltelo con nuestro equipo.': 'This order was cancelled. If you think this is a mistake, ask our team about it.',

    // Metadatos.
    'Compra — Tobacco National Company': 'Checkout — Tobacco National Company',
    'Pago de prueba — Tobacco National Company': 'Test payment — Tobacco National Company',
    'Pedido {ref} — Tobacco National Company': 'Order {ref} — Tobacco National Company',
  },
  es: {
    Qty: 'Cant.',
  },
};
export default dict;
