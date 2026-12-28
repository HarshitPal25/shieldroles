import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

// The local adapter uses the same migrations and SQL as the hosted D1 binding.
export function openLocalDatabase(path = new URL('../shieldroles.sqlite',import.meta.url)) {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
  db.exec(readFileSync(new URL('../drizzle/0000_feed_cache.sql',import.meta.url),'utf8'));
  db.exec(readFileSync(new URL('../drizzle/0001_tracker.sql',import.meta.url),'utf8'));
  return {
    prepare(sql) {
      const statement=db.prepare(sql);
      function wrapped(args) {
        return {
          bind(...values) { return wrapped(values); },
          async all() { return {results:statement.all(...args)}; },
          async run() {
            const result=statement.run(...args);
            return {meta:{changes:Number(result.changes)}};
          }
        };
      }
      return wrapped([]);
    },
    close() { db.close(); }
  };
}
