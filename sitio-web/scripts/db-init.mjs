// npm run db:init  → crea data/tnc.sqlite, aplica migraciones y carga las 64 referencias.
// npm run db:reset → borra la base local y la vuelve a crear (solo datos locales de prueba).
import { openDatabase, seedProducts } from '../db/init.mjs';

const reset = process.argv.includes('--reset');
const { db, file, applied, seeded } = openDatabase({ reset });
const resynced = seeded ? 0 : seedProducts(db);
const n = db.prepare('SELECT category, COUNT(*) AS n FROM products GROUP BY category ORDER BY category').all();
console.log(`Base: ${file}`);
console.log(`Migraciones aplicadas: ${applied.length ? applied.join(', ') : 'ninguna (ya estaba al día)'}`);
console.log(`Semilla: ${seeded || resynced} referencias (${n.map((r) => `${r.category} ${r.n}`).join(', ')})`);
db.close();
