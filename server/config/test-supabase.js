const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const { createClient } = require('@supabase/supabase-js'); // import Supabase client

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Supabase URL or Service Role Key is missing in environment variables.');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey); // initialize Supabase client

// Test the connection
async function testSupabase() {
  try {
    const { data, error } = await supabase.storage.listBuckets(); // access Supabase storage buckets
    if (error) {
      throw error;
    }
    console.log('Supabase connection successful.');
    console.log('Storage buckets:', data.map((bucket) => bucket.name));
  } catch (error) {
    console.error('FAIL: Could not connect to Supabase:', error.message);
    process.exit(1);
  }
}

testSupabase();
