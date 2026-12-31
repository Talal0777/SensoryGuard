/**
 * Starts a real PostgreSQL server for the tests and runs the real SQL files on
 * it. It lives only as long as the tests and never touches Supabase.
 */
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { Client } = require('pg');

const DATABASE = 'sensoryguard_test';
const MIGRATIONS = path.join(__dirname, '..', '..', 'supabase', 'migrations');

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

/** Supabase's scheduler is not part of plain PostgreSQL: the stub fakes it. */
const SCHEDULER =
  'create extension if not exists pg_cron with schema pg_catalog;';

async function runFile(connection, file) {
  const client = new Client(connection);
  await client.connect();
  try {
    await client.query(fs.readFileSync(file, 'utf8').replace(SCHEDULER, ''));
  } catch (error) {
    error.message = `${path.basename(file)}: ${error.message}`;
    throw error;
  } finally {
    await client.end();
  }
}

module.exports = async () => {
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const port = await freePort();
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'sensoryguard-db-'));
  // PostgreSQL refuses to run as root (only matters in Linux containers).
  const isRoot = process.getuid?.() === 0;
  if (isRoot) {
    fs.chmodSync(folder, 0o777);
  }
  const server = new EmbeddedPostgres({
    databaseDir: path.join(folder, 'data'),
    user: 'supabase_admin',
    password: 'test',
    port,
    persistent: false,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    createPostgresUser: isRoot,
    onLog: () => undefined,
    onError: () => undefined,
  });
  globalThis.stopDatabase = async () => {
    await server.stop();
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  };

  try {
    await server.initialise();
    await server.start();
    await server.createDatabase(DATABASE);

    const base = { host: '127.0.0.1', port, database: DATABASE };
    await runFile(
      { ...base, user: 'supabase_admin', password: 'test' },
      path.join(__dirname, 'supabase-stub.sql'),
    );
    const owner = { ...base, user: 'postgres', password: 'postgres' };
    for (const file of fs.readdirSync(MIGRATIONS).sort()) {
      await runFile(owner, path.join(MIGRATIONS, file));
    }
    process.env.TEST_DATABASE = JSON.stringify(owner);
  } catch (error) {
    await globalThis.stopDatabase();
    throw error;
  }
};
