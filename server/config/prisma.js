const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const { Pool } = require('pg');
const { PrismaPg } = require('@prisma/adapter-pg');
const { PrismaClient } = require('../src/generated/prisma');

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is missing in environment variables.');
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
  max: Number(process.env.DB_POOL_MAX) || 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

prisma.pool = pool;
prisma.buildSslConfig = buildSslConfig;
prisma.close = async () => {
  await prisma.$disconnect();
  await pool.end();
};

module.exports = prisma;
