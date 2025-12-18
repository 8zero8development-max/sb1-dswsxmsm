export type DataSource = 'quickbooks' | 'csv' | 'both';
export type SyncMode = 'realtime' | 'scheduled' | 'manual';
export type DataView = 'customers' | 'invoices' | 'sales_orders' | 'installs';

export interface Customer {
  id: string;
  external_id?: string;
  name: string;
  email?: string;
  phone?: string;
  billing_address?: string;
  shipping_address?: string;
  postcode?: string;
  latitude?: number;
  longitude?: number;
  data_source: 'quickbooks' | 'csv';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface Invoice {
  id: string;
  external_id?: string;
  customer_id?: string;
  invoice_number?: string;
  invoice_date?: string;
  due_date?: string;
  total_amount: number;
  status: string;
  billing_address?: string;
  postcode?: string;
  latitude?: number;
  longitude?: number;
  data_source: 'quickbooks' | 'csv';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface SalesOrder {
  id: string;
  external_id?: string;
  customer_id?: string;
  order_number?: string;
  order_date?: string;
  delivery_date?: string;
  total_amount: number;
  status: string;
  shipping_address?: string;
  postcode?: string;
  latitude?: number;
  longitude?: number;
  data_source: 'quickbooks' | 'csv';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface Install {
  id: string;
  customer_name: string;
  install_date?: string;
  product_service?: string;
  technician?: string;
  status: string;
  notes?: string;
  address?: string;
  postcode?: string;
  latitude?: number;
  longitude?: number;
  data_source: 'quickbooks' | 'csv';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface SyncLog {
  id: string;
  sync_type: 'quickbooks' | 'csv_upload';
  status: 'success' | 'error' | 'in_progress';
  records_synced: number;
  error_message?: string;
  started_at: string;
  completed_at?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  metadata?: Record<string, any>;
}

export interface UserSettings {
  id: string;
  user_id: string;
  active_data_source: DataSource;
  sync_mode: SyncMode;
  sync_interval_hours: number;
  quickbooks_connected: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  preferences?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface MapLocation {
  id: string;
  name: string;
  postcode?: string;
  latitude: number;
  longitude: number;
  type: DataView;
  data_source: 'quickbooks' | 'csv';
  amount?: number;
  status?: string;
  date?: string;
  address?: string;
  email?: string;
  phone?: string;
}

export interface FilterOptions {
  dataSource: DataSource;
  dataView: DataView;
  dateFrom?: string;
  dateTo?: string;
  minAmount?: number;
  maxAmount?: number;
  status?: string;
  postcodeArea?: string;
  searchQuery?: string;
}

export interface POI {
  id: string;
  name: string;
  type: string;
  latitude: number;
  longitude: number;
  address?: string;
  phone?: string;
  website?: string;
}

export interface POISettings {
  enabled: boolean;
  radius: number;
  types: string[];
}
