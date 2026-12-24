const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });
const fs=require('fs');

const { Pool } = require("pg"); // create connection pool form node js to supabase database

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error(
    "Database connection string is missing in environment variables.",
  );
  process.exit(1);
}

const pool = new Pool({
  connectionString,
  ssl: {
    rejectUnauthorized: true,
    ca: fs
      .readFileSync(path.resolve(__dirname, "../certs/prod-ca-2021.crt"))
      .toString(),
  },
});

async function testDatabase() {
  try {
    const info = await pool.query(
      "SELECT current_database() AS db, current_user AS user, NOW() AS server_time;",
    );
    const exit = await pool.query(
      "SELECT name, default_version, installed_version FROM pg_available_extensions WHERE name = 'btree_gist';",
    );
    console.log("Supabase connected successfully");
    console.log("Database Info:", info.rows[0]);
    console.log("Btree_gist extension info:", exit.rows[0]);
  } catch (error) {
    console.error("Error occurred while testing database connection:", error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

testDatabase();
