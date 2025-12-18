import { X, HelpCircle, Download } from 'lucide-react';

interface HelpModalProps {
  onClose: () => void;
}

export function HelpModal({ onClose }: HelpModalProps) {
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4" style={{ zIndex: 9999 }}>
      <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b flex items-center justify-between sticky top-0 bg-white">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-blue-600" />
            <h2 className="text-xl font-semibold">Help & Guide</h2>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <section>
            <h3 className="text-lg font-semibold mb-3">Getting Started</h3>
            <p className="text-gray-700 mb-2">
              This dashboard helps you visualize customer orders on a UK map. You can import data via CSV files
              or connect to QuickBooks to automatically sync your data.
            </p>
          </section>

          <section>
            <h3 className="text-lg font-semibold mb-3">Data Views</h3>
            <div className="space-y-2">
              <div className="p-3 bg-gray-50 rounded-lg">
                <div className="font-medium mb-1">Customers</div>
                <p className="text-sm text-gray-700">
                  View all customer locations on the map. Each marker represents a customer's billing address.
                </p>
              </div>
              <div className="p-3 bg-gray-50 rounded-lg">
                <div className="font-medium mb-1">Invoices</div>
                <p className="text-sm text-gray-700">
                  See invoice locations with amounts and status. Filter by date, amount, and payment status.
                </p>
              </div>
              <div className="p-3 bg-gray-50 rounded-lg">
                <div className="font-medium mb-1">Sales Orders</div>
                <p className="text-sm text-gray-700">
                  Track order locations and delivery information. Filter by order date and status.
                </p>
              </div>
            </div>
          </section>

          <section>
            <h3 className="text-lg font-semibold mb-3">CSV Import</h3>
            <p className="text-gray-700 mb-3">
              Import your data using CSV files. The system will automatically extract UK postcodes
              and convert them to map coordinates.
            </p>

            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-3">
              <h4 className="font-medium text-blue-900 mb-2">Required Fields by Data Type</h4>
              <div className="space-y-2 text-sm">
                <div>
                  <span className="font-medium">Customers:</span> name, address
                </div>
                <div>
                  <span className="font-medium">Invoices:</span> customer_name, invoice_number, total_amount, address
                </div>
                <div>
                  <span className="font-medium">Sales Orders:</span> customer_name, order_number, total_amount, address
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <p className="font-medium text-sm">Download Sample CSV Templates:</p>
              <div className="flex gap-2">
                <a
                  href="/sample-customers.csv"
                  download
                  className="flex items-center gap-2 px-3 py-2 bg-white border rounded-lg hover:bg-gray-50 text-sm"
                >
                  <Download className="w-4 h-4" />
                  Customers Template
                </a>
                <a
                  href="/sample-invoices.csv"
                  download
                  className="flex items-center gap-2 px-3 py-2 bg-white border rounded-lg hover:bg-gray-50 text-sm"
                >
                  <Download className="w-4 h-4" />
                  Invoices Template
                </a>
                <a
                  href="/sample-orders.csv"
                  download
                  className="flex items-center gap-2 px-3 py-2 bg-white border rounded-lg hover:bg-gray-50 text-sm"
                >
                  <Download className="w-4 h-4" />
                  Orders Template
                </a>
              </div>
            </div>
          </section>

          <section>
            <h3 className="text-lg font-semibold mb-3">Filtering Data</h3>
            <p className="text-gray-700 mb-2">
              Click the "Filters" button to refine your view:
            </p>
            <ul className="list-disc list-inside space-y-1 text-gray-700">
              <li>Filter by data source (CSV, QuickBooks, or both)</li>
              <li>Filter by date range for invoices and orders</li>
              <li>Filter by status (Paid, Pending, Overdue, etc.)</li>
              <li>Filter by postcode area (e.g., "SW1" for Southwest London)</li>
              <li>Search by customer or record name</li>
            </ul>
          </section>

          <section>
            <h3 className="text-lg font-semibold mb-3">QuickBooks Integration</h3>
            <p className="text-gray-700 mb-2">
              To connect QuickBooks:
            </p>
            <ol className="list-decimal list-inside space-y-1 text-gray-700">
              <li>Open Settings and select QuickBooks as your data source</li>
              <li>Choose your sync mode (manual, real-time, or scheduled)</li>
              <li>Click the authentication button to connect your QuickBooks account</li>
              <li>Authorize the application to access your data</li>
              <li>Your data will sync automatically based on your settings</li>
            </ol>
          </section>

          <section>
            <h3 className="text-lg font-semibold mb-3">Map Features</h3>
            <ul className="list-disc list-inside space-y-1 text-gray-700">
              <li>Click on any marker to see detailed information</li>
              <li>Zoom and pan to explore different regions</li>
              <li>Blue markers indicate QuickBooks data</li>
              <li>Green markers indicate CSV imported data</li>
              <li>The map automatically fits all visible locations</li>
            </ul>
          </section>

          <section>
            <h3 className="text-lg font-semibold mb-3">Exporting Data</h3>
            <p className="text-gray-700">
              Click the "Export" button to download the currently displayed data as a CSV file.
              The export will include all filtered results with location coordinates.
            </p>
          </section>

          <section className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
            <h4 className="font-medium text-yellow-900 mb-2">UK Postcodes</h4>
            <p className="text-sm text-yellow-800">
              This dashboard is optimized for UK postcodes. Ensure your address data includes valid
              UK postcodes for accurate mapping. The system will attempt to extract postcodes from
              full addresses automatically.
            </p>
          </section>
        </div>

        <div className="p-6 border-t">
          <button
            onClick={onClose}
            className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            Got it!
          </button>
        </div>
      </div>
    </div>
  );
}
