# Order Mapping Dashboard

A comprehensive dashboard for visualizing customer orders on a UK map with support for CSV imports and QuickBooks integration.

## Features

### Data Visualization
- Interactive UK map using Leaflet and OpenStreetMap
- View customers, invoices, and sales orders on the map
- Color-coded markers for different data sources (CSV vs QuickBooks)
- Clickable markers with detailed information popups

### Data Sources
- **CSV Import**: Upload customer, invoice, or order data via CSV files
- **QuickBooks Integration**: Connect to QuickBooks for automatic data sync (requires setup)
- **Flexible Configuration**: Use CSV only, QuickBooks only, or both combined

### UK Postcode Geocoding
- Automatic extraction of UK postcodes from addresses
- Real-time geocoding using postcodes.io API
- Support for various postcode formats
- Bulk geocoding with progress tracking

### Advanced Filtering
- Filter by data source (CSV, QuickBooks, or both)
- Date range filtering for invoices and orders
- Amount range filtering
- Status filtering (Paid, Pending, Overdue, etc.)
- Postcode area filtering
- Search by name

### Data Management
- Drag-and-drop CSV upload with preview
- Smart column mapping for flexible CSV formats
- CSV export of filtered data
- Sync history tracking
- Configurable sync modes (manual, real-time, scheduled)

### User Interface
- Clean, professional design with Tailwind CSS
- Responsive layout
- Real-time statistics dashboard
- Help documentation with sample CSV templates
- Settings panel for customization

## Getting Started

### Prerequisites
- Node.js 18+
- Supabase account (database already configured)

### Installation

```bash
npm install
```

### Running the Application

```bash
npm run dev
```

The application will be available at `http://localhost:5173`

### Building for Production

```bash
npm run build
```

## Using the Dashboard

### Importing CSV Data

1. Click the "Import CSV" button in the header
2. Select the data view (Customers, Invoices, or Sales Orders)
3. Drag and drop your CSV file or click to browse
4. Map your CSV columns to the required fields
5. Click "Import Data" to upload and geocode

**Required Fields:**
- Customers: name, address
- Invoices: customer_name, invoice_number, total_amount, address
- Sales Orders: customer_name, order_number, total_amount, address

### Sample CSV Templates

Download sample templates from the Help menu:
- `/public/sample-customers.csv`
- `/public/sample-invoices.csv`
- `/public/sample-orders.csv`

### Filtering Data

Click the "Filters" button to refine your view:
- Filter by data source
- Set date ranges
- Filter by status
- Search by postcode area
- Search by name

### Exporting Data

Click the "Export" button to download the currently displayed data as a CSV file with geocoded coordinates.

## QuickBooks Integration

To use QuickBooks integration:

1. Open Settings
2. Select "QuickBooks Only" or "Both Sources"
3. Choose your sync mode:
   - **Manual**: Sync only when you click refresh
   - **Real-time**: Sync on every page load
   - **Scheduled**: Automatic sync at set intervals
4. Connect your QuickBooks account (requires OAuth setup)

## Technology Stack

- **Frontend**: React 18 with TypeScript
- **Styling**: Tailwind CSS
- **Mapping**: Leaflet with OpenStreetMap
- **Database**: Supabase (PostgreSQL)
- **CSV Parsing**: PapaParse
- **Geocoding**: postcodes.io API (free UK postcode lookup)
- **Icons**: Lucide React
- **Build Tool**: Vite

## Database Schema

The application uses Supabase with the following tables:
- `customers` - Customer information with geocoded locations
- `invoices` - Invoice data with billing addresses
- `sales_orders` - Sales order data with shipping addresses
- `sync_logs` - Synchronization history
- `user_settings` - User preferences and configuration

## API Endpoints

The dashboard uses:
- Supabase REST API for data storage and retrieval
- postcodes.io API for UK postcode geocoding
- QuickBooks OAuth API (when configured)

## Development

### Project Structure

```
src/
  components/
    CSVImport.tsx      - CSV upload and import component
    MapView.tsx        - Leaflet map visualization
    Settings.tsx       - Settings and configuration
    HelpModal.tsx      - Help documentation
  services/
    geocoding.ts       - UK postcode geocoding service
  lib/
    supabase.ts        - Supabase client configuration
  types/
    index.ts           - TypeScript type definitions
  App.tsx              - Main application component
  main.tsx             - Application entry point
  index.css            - Global styles
```

### Adding New Features

1. Create new components in `src/components/`
2. Add types to `src/types/index.ts`
3. Update database schema with new migrations if needed
4. Update the help documentation

## Security

- Row Level Security (RLS) enabled on all Supabase tables
- QuickBooks OAuth tokens stored securely
- No sensitive data exposed in client-side code
- HTTPS only for API communications

## License

Proprietary - All rights reserved

## Support

For help and documentation, click the Help icon (?) in the dashboard header.
