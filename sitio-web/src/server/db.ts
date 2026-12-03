// Una sola conexión a la base local por proceso (también entre recargas del servidor de desarrollo).
import type { DatabaseSync } from 'node:sqlite';
import { openDatabase } from '../../db/init.mjs';
import { config } from './config';

const g = globalThis as unknown as { __tncDb?: DatabaseSync };

export function db(): DatabaseSync {
  // Con el servidor del programa no hay base local (en un alojamiento sin disco no se podría escribir).
  if (config.backend === 'supabase') throw new Error('La base local no se usa con el servidor del programa (SUPABASE_URL).');
  if (!g.__tncDb) g.__tncDb = openDatabase().db as DatabaseSync;
  return g.__tncDb;
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** Ejecuta fn en una transacción (IMMEDIATE: dos peticiones a la vez no se pisan). */
export function tx<T>(fn: () => T): T {
  const d = db();
  d.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    d.exec('COMMIT');
    return out;
  } catch (e) {
    d.exec('ROLLBACK');
    throw e;
  }
}

export function getSetting(key: string): string | null {
  const r = db().prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  return r?.value ?? null;
}

export function setSetting(key: string, value: string | null): void {
  if (value === null) db().prepare('DELETE FROM settings WHERE key = ?').run(key);
  else db().prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
}

export function logSync(system: string, operation: string, ref: string | null, ok: boolean, detail?: string): void {
  if (config.backend === 'supabase') {
    console[ok ? 'log' : 'error'](`[${system}] ${operation} ${ref ?? ''} ${ok ? 'ok' : 'error'} ${detail ?? ''}`);
    return;
  }
  db().prepare('INSERT INTO sync_log (at, system, operation, ref, ok, detail) VALUES (?, ?, ?, ?, ?, ?)').run(nowIso(), system, operation, ref, ok ? 1 : 0, detail?.slice(0, 2000) ?? null);
}
