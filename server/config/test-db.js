const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const { Pool } = require('pg'); // create connection pool from Node.js to Supabase database

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error('Database connection string is missing in environment variables.');
  process.exit(1);
}

function buildSslConfig(url) {
  const { hostname } = new URL(url);
  const isDevOrTest =
    process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test';

  if (isDevOrTest && ['localhost', '127.0.0.1', '::1'].includes(hostname)) {
    return false;
  }

  const caPath = process.env.DB_SSL_CA_PATH
    ? path.resolve(process.env.DB_SSL_CA_PATH)
    : path.resolve(__dirname, '../certs/prod-ca-2021.crt');

  if (fs.existsSync(caPath)) {
    return {
      rejectUnauthorized: true,
      ca: fs.readFileSync(caPath, 'utf8'),
    };
  }

  if (!isDevOrTest) {
    throw new Error(`Missing required database SSL CA certificate at ${caPath}`);
  }

  console.warn(
    `Warning: CA cert not found at ${caPath}; using unverified TLS in ${process.env.NODE_ENV}.`
  );
  return { rejectUnauthorized: false };
}

const pool = new Pool({
  connectionString,
  ssl: buildSslConfig(connectionString),
  connectionTimeoutMillis: 10000,
});

async function testDatabase() {
  try {
    const info = await pool.query(
      'SELECT current_database() AS db, current_user AS user, NOW() AS server_time;'
    );
    const ext = await pool.query(
      "SELECT name, default_version, installed_version FROM pg_available_extensions WHERE name = 'btree_gist';"
    );
    console.log('Supabase connected successfully');
    console.log('Database Info:', info.rows[0]);
    console.log('btree_gist extension info:', ext.rows[0]);
  } catch (error) {
    console.error('Error occurred while testing database connection:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

testDatabase();
