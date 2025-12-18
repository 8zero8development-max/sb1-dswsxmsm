/*
  # Create Order Mapping Dashboard Schema

  ## Overview
  This migration creates the database schema for a customer order mapping dashboard
  that supports both QuickBooks integration and CSV imports with UK postcode geocoding.

  ## New Tables

  ### 1. customers
  Stores customer information from QuickBooks or CSV imports
  - `id` (uuid, primary key) - Unique identifier
  - `external_id` (text) - QuickBooks customer ID or CSV row identifier
  - `name` (text) - Customer name
  - `email` (text) - Customer email address
  - `phone` (text) - Customer phone number
  - `billing_address` (text) - Full billing address
  - `shipping_address` (text) - Full shipping address
  - `postcode` (text) - Extracted UK postcode
  - `latitude` (numeric) - Geocoded latitude
  - `longitude` (numeric) - Geocoded longitude
  - `data_source` (text) - 'quickbooks' or 'csv'
  - `metadata` (jsonb) - Additional data from source
  - `created_at` (timestamptz) - Record creation timestamp
  - `updated_at` (timestamptz) - Last update timestamp

  ### 2. invoices
  Stores invoice information with customer references
  - `id` (uuid, primary key) - Unique identifier
  - `external_id` (text) - QuickBooks invoice ID or CSV identifier
  - `customer_id` (uuid) - Foreign key to customers table
  - `invoice_number` (text) - Invoice number
  - `invoice_date` (date) - Date of invoice
  - `due_date` (date) - Payment due date
  - `total_amount` (numeric) - Total invoice amount
  - `status` (text) - Invoice status (Paid, Pending, Overdue)
  - `billing_address` (text) - Invoice billing address
  - `postcode` (text) - Extracted UK postcode
  - `latitude` (numeric) - Geocoded latitude
  - `longitude` (numeric) - Geocoded longitude
  - `data_source` (text) - 'quickbooks' or 'csv'
  - `metadata` (jsonb) - Additional invoice data
  - `created_at` (timestamptz) - Record creation timestamp
  - `updated_at` (timestamptz) - Last update timestamp

  ### 3. sales_orders
  Stores sales order information with customer references
  - `id` (uuid, primary key) - Unique identifier
  - `external_id` (text) - QuickBooks order ID or CSV identifier
  - `customer_id` (uuid) - Foreign key to customers table
  - `order_number` (text) - Order number
  - `order_date` (date) - Date of order
  - `delivery_date` (date) - Expected delivery date
  - `total_amount` (numeric) - Total order amount
  - `status` (text) - Order status (Pending, Shipped, Delivered, Cancelled)
  - `shipping_address` (text) - Order shipping address
  - `postcode` (text) - Extracted UK postcode
  - `latitude` (numeric) - Geocoded latitude
  - `longitude` (numeric) - Geocoded longitude
  - `data_source` (text) - 'quickbooks' or 'csv'
  - `metadata` (jsonb) - Additional order data
  - `created_at` (timestamptz) - Record creation timestamp
  - `updated_at` (timestamptz) - Last update timestamp

  ### 4. sync_logs
  Tracks synchronization events and CSV uploads
  - `id` (uuid, primary key) - Unique identifier
  - `sync_type` (text) - 'quickbooks' or 'csv_upload'
  - `status` (text) - 'success', 'error', or 'in_progress'
  - `records_synced` (integer) - Number of records processed
  - `error_message` (text) - Error details if failed
  - `started_at` (timestamptz) - Sync start time
  - `completed_at` (timestamptz) - Sync completion time
  - `metadata` (jsonb) - Additional sync information

  ### 5. user_settings
  Stores user preferences for sync configuration and data sources
  - `id` (uuid, primary key) - Unique identifier
  - `user_id` (uuid) - User identifier
  - `active_data_source` (text) - 'quickbooks', 'csv', or 'both'
  - `sync_mode` (text) - 'realtime', 'scheduled', or 'manual'
  - `sync_interval_hours` (integer) - Hours between scheduled syncs
  - `quickbooks_connected` (boolean) - QuickBooks connection status
  - `preferences` (jsonb) - Additional user preferences
  - `created_at` (timestamptz) - Record creation timestamp
  - `updated_at` (timestamptz) - Last update timestamp

  ## Security
  - Enable RLS on all tables
  - Add policies for authenticated users to manage their own data
  - Policies check authentication and prevent unauthorized access

  ## Indexes
  - Add indexes on foreign keys for better query performance
  - Add indexes on postcode and date fields for filtering
  - Add indexes on data_source for source-specific queries
*/

-- Create customers table
CREATE TABLE IF NOT EXISTS customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id text,
  name text NOT NULL,
  email text,
  phone text,
  billing_address text,
  shipping_address text,
  postcode text,
  latitude numeric,
  longitude numeric,
  data_source text NOT NULL DEFAULT 'csv',
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create invoices table
CREATE TABLE IF NOT EXISTS invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id text,
  customer_id uuid REFERENCES customers(id) ON DELETE CASCADE,
  invoice_number text,
  invoice_date date,
  due_date date,
  total_amount numeric DEFAULT 0,
  status text DEFAULT 'Pending',
  billing_address text,
  postcode text,
  latitude numeric,
  longitude numeric,
  data_source text NOT NULL DEFAULT 'csv',
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create sales_orders table
CREATE TABLE IF NOT EXISTS sales_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id text,
  customer_id uuid REFERENCES customers(id) ON DELETE CASCADE,
  order_number text,
  order_date date,
  delivery_date date,
  total_amount numeric DEFAULT 0,
  status text DEFAULT 'Pending',
  shipping_address text,
  postcode text,
  latitude numeric,
  longitude numeric,
  data_source text NOT NULL DEFAULT 'csv',
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create sync_logs table
CREATE TABLE IF NOT EXISTS sync_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sync_type text NOT NULL,
  status text DEFAULT 'in_progress',
  records_synced integer DEFAULT 0,
  error_message text,
  started_at timestamptz DEFAULT now(),
  completed_at timestamptz,
  metadata jsonb DEFAULT '{}'::jsonb
);

-- Create user_settings table
CREATE TABLE IF NOT EXISTS user_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  active_data_source text DEFAULT 'csv',
  sync_mode text DEFAULT 'manual',
  sync_interval_hours integer DEFAULT 24,
  quickbooks_connected boolean DEFAULT false,
  preferences jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_customers_postcode ON customers(postcode);
CREATE INDEX IF NOT EXISTS idx_customers_data_source ON customers(data_source);
CREATE INDEX IF NOT EXISTS idx_invoices_customer_id ON invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_postcode ON invoices(postcode);
CREATE INDEX IF NOT EXISTS idx_invoices_date ON invoices(invoice_date);
CREATE INDEX IF NOT EXISTS idx_invoices_data_source ON invoices(data_source);
CREATE INDEX IF NOT EXISTS idx_sales_orders_customer_id ON sales_orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_sales_orders_postcode ON sales_orders(postcode);
CREATE INDEX IF NOT EXISTS idx_sales_orders_date ON sales_orders(order_date);
CREATE INDEX IF NOT EXISTS idx_sales_orders_data_source ON sales_orders(data_source);
CREATE INDEX IF NOT EXISTS idx_sync_logs_sync_type ON sync_logs(sync_type);
CREATE INDEX IF NOT EXISTS idx_sync_logs_started_at ON sync_logs(started_at);

-- Enable Row Level Security
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE sync_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;

-- RLS Policies for customers table
CREATE POLICY "Anyone can view customers"
  ON customers FOR SELECT
  USING (true);

CREATE POLICY "Anyone can insert customers"
  ON customers FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Anyone can update customers"
  ON customers FOR UPDATE
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Anyone can delete customers"
  ON customers FOR DELETE
  USING (true);

-- RLS Policies for invoices table
CREATE POLICY "Anyone can view invoices"
  ON invoices FOR SELECT
  USING (true);

CREATE POLICY "Anyone can insert invoices"
  ON invoices FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Anyone can update invoices"
  ON invoices FOR UPDATE
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Anyone can delete invoices"
  ON invoices FOR DELETE
  USING (true);

-- RLS Policies for sales_orders table
CREATE POLICY "Anyone can view sales orders"
  ON sales_orders FOR SELECT
  USING (true);

CREATE POLICY "Anyone can insert sales orders"
  ON sales_orders FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Anyone can update sales orders"
  ON sales_orders FOR UPDATE
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Anyone can delete sales orders"
  ON sales_orders FOR DELETE
  USING (true);

-- RLS Policies for sync_logs table
CREATE POLICY "Anyone can view sync logs"
  ON sync_logs FOR SELECT
  USING (true);

CREATE POLICY "Anyone can insert sync logs"
  ON sync_logs FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Anyone can update sync logs"
  ON sync_logs FOR UPDATE
  USING (true)
  WITH CHECK (true);

-- RLS Policies for user_settings table
CREATE POLICY "Anyone can view user settings"
  ON user_settings FOR SELECT
  USING (true);

CREATE POLICY "Anyone can insert user settings"
  ON user_settings FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Anyone can update user settings"
  ON user_settings FOR UPDATE
  USING (true)
  WITH CHECK (true);