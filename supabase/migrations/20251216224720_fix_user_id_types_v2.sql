/*
  # Fix User ID Type for Multi-User Support

  1. Changes
    - Convert `quickbooks_connections.user_id` from text to uuid to match auth.users
    - Update RLS policies to use auth.uid() for proper user isolation
    - Ensure user_settings has proper RLS policies

  2. Security
    - Users can only access their own settings and connections
    - Policies check auth.uid() matches user_id
*/

-- Drop old policy first
DROP POLICY IF EXISTS "Allow all operations on quickbooks_connections" ON quickbooks_connections;

-- Update quickbooks_connections table
DO $$
BEGIN
  -- Delete all rows first since 'default' is not a valid UUID
  DELETE FROM quickbooks_connections;
  
  -- Drop the column and recreate it with proper type
  ALTER TABLE quickbooks_connections DROP COLUMN user_id;
  ALTER TABLE quickbooks_connections ADD COLUMN user_id uuid NOT NULL;
END $$;

-- Create proper RLS policies for quickbooks_connections
CREATE POLICY "Users can view own quickbooks connections"
  ON quickbooks_connections
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own quickbooks connections"
  ON quickbooks_connections
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own quickbooks connections"
  ON quickbooks_connections
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own quickbooks connections"
  ON quickbooks_connections
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Create proper RLS policies for user_settings
DROP POLICY IF EXISTS "Allow all operations on user_settings" ON user_settings;

CREATE POLICY "Users can view own settings"
  ON user_settings
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own settings"
  ON user_settings
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own settings"
  ON user_settings
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own settings"
  ON user_settings
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);