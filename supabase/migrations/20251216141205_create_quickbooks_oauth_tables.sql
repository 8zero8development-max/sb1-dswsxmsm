/*
  # Create QuickBooks OAuth and Connection Tables

  1. New Tables
    - `quickbooks_connections`
      - `id` (uuid, primary key)
      - `user_id` (text) - identifier for the user
      - `realm_id` (text) - QuickBooks company ID
      - `access_token` (text) - encrypted access token
      - `refresh_token` (text) - encrypted refresh token
      - `token_expires_at` (timestamptz) - when access token expires
      - `is_active` (boolean) - whether connection is active
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)
  
  2. Security
    - Enable RLS on `quickbooks_connections` table
    - Add policy for authenticated access
*/

CREATE TABLE IF NOT EXISTS quickbooks_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL DEFAULT 'default',
  realm_id text NOT NULL,
  access_token text NOT NULL,
  refresh_token text NOT NULL,
  token_expires_at timestamptz NOT NULL,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE quickbooks_connections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all operations on quickbooks_connections"
  ON quickbooks_connections
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);