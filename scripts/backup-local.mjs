// Take a consistent SQLite snapshot, including any committed WAL contents.
import { existsSync, mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
const directory = resolve(process.env.DATA_DIR || 'data');
const file = resolve(directory, 'folio.sqlite');
if (existsSync(file)) {
 mkdirSync(resolve(directory, 'backups'), { recursive: true });
 const destination = resolve(directory, 'backups', `folio-${Date.now()}.sqlite`);
 const db = new DatabaseSync(file);
 db.prepare('VACUUM INTO ?').run(destination);
 db.close();
 console.log(`Consistent local backup saved: ${destination}`);
} else console.log('No existing local database to back up.');
