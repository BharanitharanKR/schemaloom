import { DatabaseSync } from 'node:sqlite';
import { SchemaLoomServer } from './server.ts';

const db = new DatabaseSync(process.env.SCHEMALOOM_DB_PATH ?? ':memory:');
const server = new SchemaLoomServer(db);
const { url } = await server.listen(Number(process.env.PORT ?? 4530), process.env.HOST ?? '127.0.0.1');
console.log(`[schemaloom] Server listening on ${url}`);
