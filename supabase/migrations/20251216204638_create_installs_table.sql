/*
  # Create installs table for tracking installation locations

  1. New Tables
    - `installs`
      - `id` (uuid, primary key) - Unique identifier for each install
      - `customer_name` (text) - Name of the customer
      - `install_date` (date) - Date of installation
      - `product_service` (text) - Product or service installed
      - `technician` (text) - Technician who performed the install
      - `status` (text) - Status of the install (Completed, Scheduled, Cancelled)
      - `notes` (text) - Additional notes about the install
      - `address` (text) - Full address of the install location
      - `postcode` (text) - UK postcode
      - `latitude` (numeric) - Geocoded latitude
      - `longitude` (numeric) - Geocoded longitude
      - `data_source` (text) - Source of the data (csv or quickbooks)
      - `metadata` (jsonb) - Additional flexible data storage
      - `created_at` (timestamptz) - Record creation timestamp
      - `updated_at` (timestamptz) - Record update timestamp

  2. Security
    - Enable RLS on `installs` table
    - Add policy for authenticated users to read all installs
    - Add policy for authenticated users to insert installs
    - Add policy for authenticated users to update installs
    - Add policy for authenticated users to delete installs

  3. Indexes
    - Add index on postcode for filtering
    - Add index on install_date for date range queries
    - Add index on status for status filtering
    - Add index on data_source for source filtering
    - Add spatial index on latitude/longitude for map queries
*/

CREATE TABLE IF NOT EXISTS installs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_name text NOT NULL,
  install_date date,
  product_service text,
  technician text,
  status text DEFAULT 'Scheduled',
  notes text,
  address text,
  postcode text,
  latitude numeric,
  longitude numeric,
  data_source text DEFAULT 'csv',
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE installs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read all installs"
  ON installs FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can insert installs"
  ON installs FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Authenticated users can update installs"
  ON installs FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Authenticated users can delete installs"
  ON installs FOR DELETE
  TO authenticated
  USING (true);

CREATE INDEX IF NOT EXISTS idx_installs_postcode ON installs(postcode);
CREATE INDEX IF NOT EXISTS idx_installs_install_date ON installs(install_date);
CREATE INDEX IF NOT EXISTS idx_installs_status ON installs(status);
CREATE INDEX IF NOT EXISTS idx_installs_data_source ON installs(data_source);
CREATE INDEX IF NOT EXISTS idx_installs_location ON installs(latitude, longitude);
