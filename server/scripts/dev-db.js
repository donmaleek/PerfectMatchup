// Local development database (no Docker needed). Data is kept in server/.devdb.
// Connection: postgresql://pm:pm@localhost:55432/perfectmatch
import fs from 'node:fs';
import EmbeddedPostgres from 'embedded-postgres';

const dir = new URL('../.devdb', import.meta.url).pathname;
const fresh = !fs.existsSync(dir);
const pg = new EmbeddedPostgres({ databaseDir: dir, user: 'pm', password: 'pm', port: 55432, persistent: true });
if (fresh) await pg.initialise();
await pg.start();
if (fresh) await pg.createDatabase('perfectmatch');
console.log('Dev database ready on port 55432');
const stop = async () => { await pg.stop(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
setInterval(() => {}, 1 << 30);
