const path = require('path');
const dotenv = require('dotenv');
const { Client } = require('pg');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const EXPECTED_TABLES = [
  'amenities',
  'audit_logs',
  'booking_status_history',
  'bookings',
  'charges',
  'notifications',
  'payments',
  'rates',
  'refresh_tokens',
  'refunds',
  'room_photos',
  'room_type_amenities',
  'room_types',
  'rooms',
  'users',
  'webhook_events',
];

const TEST_IDS = {
  userId: '11111111-1111-4111-8111-111111111111',
  roomTypeId: '22222222-2222-4222-8222-222222222222',
  roomId: '33333333-3333-4333-8333-333333333333',
  booking1Id: '44444444-4444-4444-8444-444444444444',
  booking2Id: '55555555-5555-4555-8555-555555555555',
  bookingOverlapId: '66666666-6666-4666-8666-666666666666',
  bookingInvalidDatesId: '77777777-7777-4777-8777-777777777777',
};

function isLocalHost(connectionString) {
  const parsed = new URL(connectionString);
  return ['localhost', '127.0.0.1', '::1'].includes(parsed.hostname);
}

async function insertBooking(client, { id, code, checkIn, checkOut, status }) {
  await client.query(
    `INSERT INTO bookings (
      id, booking_code, guest_id, room_id, check_in, check_out, status,
      nightly_prices_snapshot, tax_rate_snapshot, room_subtotal, tax_amount, total_amount, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, '[]'::jsonb, 10.00, 300.00, 30.00, 330.00, NOW());`,
    [id, code, TEST_IDS.userId, TEST_IDS.roomId, checkIn, checkOut, status]
  );
}

async function expectErrorCode(client, savepointName, expectedCode, label, fn) {
  await client.query(`SAVEPOINT ${savepointName}`);
  try {
    await fn();
    await client.query(`RELEASE SAVEPOINT ${savepointName}`);
    throw new Error(`Expected ${label} to fail with SQLSTATE ${expectedCode}, but it succeeded.`);
  } catch (err) {
    if (err.code === expectedCode) {
      await client.query(`ROLLBACK TO SAVEPOINT ${savepointName}`);
      await client.query(`RELEASE SAVEPOINT ${savepointName}`);
      console.log(`PASS: ${label} rejected with SQLSTATE ${err.code} (${err.constraint || err.message})`);
      return;
    }
    throw err;
  }
}

async function main() {
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('FAIL: Missing DIRECT_URL or DATABASE_URL environment variable.');
    process.exit(1);
  }

  const client = new Client({
    connectionString,
    ssl: isLocalHost(connectionString) ? false : { rejectUnauthorized: false },
    connectionTimeoutMillis: 10000,
  });

  let inTransaction = false;

  try {
    await client.connect();

    // 1. Verify all 16 application tables exist in public schema.
    const tablesRes = await client.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      ORDER BY table_name;
    `);
    const actualTables = new Set(tablesRes.rows.map((r) => r.table_name));
    const missingTables = EXPECTED_TABLES.filter((t) => !actualTables.has(t));
    if (missingTables.length > 0) {
      throw new Error(`Missing required tables: ${missingTables.join(', ')}`);
    }
    console.log(`PASS: All ${EXPECTED_TABLES.length} application tables exist in public schema.`);

    // 2. Verify btree_gist extension is installed.
    const extRes = await client.query(
      "SELECT extname FROM pg_extension WHERE extname = 'btree_gist';"
    );
    if (extRes.rowCount !== 1) {
      throw new Error("Required extension 'btree_gist' is not installed.");
    }
    console.log('PASS: btree_gist extension is installed.');

    // 3. Exercise booking constraints inside a rolled-back transaction.
    await client.query('BEGIN');
    inTransaction = true;

    await client.query(
      `INSERT INTO users (id, email, password_hash, full_name, role, updated_at)
       VALUES ($1, 'ci-constraint-check@example.com', 'not-a-real-hash', 'CI Check', 'GUEST', NOW());`,
      [TEST_IDS.userId]
    );
    await client.query(
      `INSERT INTO room_types (id, name, slug, max_occupancy, base_price, updated_at)
       VALUES ($1, 'CI Constraint Room Type', 'ci-constraint-room-type', 2, 150.00, NOW());`,
      [TEST_IDS.roomTypeId]
    );
    await client.query(
      `INSERT INTO rooms (id, room_number, room_type_id, updated_at)
       VALUES ($1, 'CI-999', $2, NOW());`,
      [TEST_IDS.roomId, TEST_IDS.roomTypeId]
    );

    await insertBooking(client, {
      id: TEST_IDS.booking1Id,
      code: 'CI-TEST-001',
      checkIn: '2026-12-25',
      checkOut: '2026-12-28',
      status: 'HELD',
    });
    console.log('PASS: Initial active booking (2026-12-25 -> 2026-12-28) inserted.');

    // Adjacent same-day turnover must succeed under half-open [) daterange.
    await client.query('SAVEPOINT sp_adjacent');
    await insertBooking(client, {
      id: TEST_IDS.booking2Id,
      code: 'CI-TEST-002',
      checkIn: '2026-12-28',
      checkOut: '2026-12-30',
      status: 'CONFIRMED',
    });
    await client.query('RELEASE SAVEPOINT sp_adjacent');
    console.log('PASS: Adjacent same-day turnover (2026-12-28 -> 2026-12-30) allowed.');

    // AT-001: Overlapping active booking must fail with 23P01.
    await expectErrorCode(
      client,
      'sp_overlap',
      '23P01',
      'Overlapping active booking (AT-001)',
      () =>
        insertBooking(client, {
          id: TEST_IDS.bookingOverlapId,
          code: 'CI-TEST-003',
          checkIn: '2026-12-26',
          checkOut: '2026-12-29',
          status: 'HELD',
        })
    );

    // Invalid stay dates (check_out <= check_in) must fail with 23514.
    await expectErrorCode(
      client,
      'sp_dates',
      '23514',
      'Invalid stay date range (check_out <= check_in)',
      () =>
        insertBooking(client, {
          id: TEST_IDS.bookingInvalidDatesId,
          code: 'CI-TEST-004',
          checkIn: '2026-12-28',
          checkOut: '2026-12-28',
          status: 'HELD',
        })
    );

    console.log('ALL DATABASE CONSTRAINT CHECKS PASSED (transaction rolled back).');
  } catch (err) {
    console.error('FAIL:', err.message);
    process.exitCode = 1;
  } finally {
    if (inTransaction) {
      await client.query('ROLLBACK').catch(() => {});
    }
    await client.end().catch(() => {});
  }
}

main();
