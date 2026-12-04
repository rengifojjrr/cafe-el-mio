-- El sitio ya no se conecta con Odoo (la empresa lo deja): fuera el ID de Odoo de cada referencia, el
-- origen «odoo» de los precios y el pedido de venta enlazado en Odoo con su estado de sincronización.
-- Solo la base local de desarrollo y pruebas; en producción el sitio usa el servidor del programa.
ALTER TABLE products DROP COLUMN odoo_id;
ALTER TABLE products DROP COLUMN source;
ALTER TABLE orders DROP COLUMN odoo_order_id;
ALTER TABLE orders DROP COLUMN sync_status;
