import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY!;

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function createUser() {
  const email = 'alex808@routeoptimizer.local';
  const password = 'Wankd0gs123';

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true
  });

  if (error) {
    console.error('Error creating user:', error.message);
    process.exit(1);
  }

  console.log('User created successfully!');
  console.log('Email:', email);
  console.log('User ID:', data.user.id);
  console.log('\nYou can now sign in with:');
  console.log('Username: alex808');
  console.log('Password: Wankd0gs123');
}

createUser();
