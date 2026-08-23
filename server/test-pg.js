import pg from 'pg';
const { Client } = pg;

const passwords = [
  'postgres', 'password', 'admin', 'root', '123456', '12345678', '1234', 
  'adhon', 'adhon123', 'HealthMonitor', 'healthmonitor', 'Postgres', 'Postgres@123',
  'Admin@123', 'Password@123', 'postgres123', 'root123', 'system', ''
];

const users = ['postgres', 'adhon'];

async function test() {
  for (const user of users) {
    for (const p of passwords) {
      const client = new Client({
        host: 'localhost',
        port: 5432,
        user: user,
        password: p,
        database: 'postgres',
        connectionTimeoutMillis: 1000
      });
      try {
        await client.connect();
        console.log(`SUCCESS! User: ${user}, Password: "${p}"`);
        await client.end();
        process.exit(0);
      } catch (err) {
        // failed
      }
    }
  }
  console.log('No password matched from list.');
  process.exit(1);
}

test();
