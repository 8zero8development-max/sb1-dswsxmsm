import { useState, useRef } from 'react';
import Papa from 'papaparse';
import { Upload, X, CheckCircle, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { extractUKPostcode, geocodeUKPostcode } from '../services/geocoding';
import type { DataView } from '../types';

interface CSVImportProps {
  onClose: () => void;
  onSuccess: () => void;
  dataView: DataView;
}

interface ColumnMapping {
  [key: string]: string;
}

export function CSVImport({ onClose, onSuccess, dataView }: CSVImportProps) {
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [previewData, setPreviewData] = useState<Record<string, unknown>[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const requiredFields: Record<DataView, string[]> = {
    customers: ['name', 'address'],
    invoices: ['customer_name', 'invoice_number', 'total_amount', 'address'],
    sales_orders: ['customer_name', 'order_number', 'total_amount', 'address'],
    installs: ['customer_name', 'address']
  };

  const availableFields: Record<DataView, string[]> = {
    customers: ['name', 'email', 'phone', 'address', 'postcode'],
    invoices: ['customer_name', 'invoice_number', 'invoice_date', 'due_date', 'total_amount', 'status', 'address', 'postcode'],
    sales_orders: ['customer_name', 'order_number', 'order_date', 'delivery_date', 'total_amount', 'status', 'address', 'postcode'],
    installs: ['customer_name', 'install_date', 'product_service', 'technician', 'status', 'notes', 'address', 'postcode']
  };

  const handleFileSelect = (selectedFile: File) => {
    setFile(selectedFile);
    setError(null);

    Papa.parse(selectedFile, {
      header: true,
      preview: 5,
      complete: (results) => {
        setHeaders(results.meta.fields || []);
        setPreviewData(results.data);

        const autoMapping: ColumnMapping = {};
        (results.meta.fields || []).forEach((header) => {
          const normalized = header.toLowerCase().trim();
          availableFields[dataView].forEach((field) => {
            if (normalized.includes(field) || field.includes(normalized)) {
              autoMapping[field] = header;
            }
          });
        });
        setMapping(autoMapping);
      },
      error: (error) => {
        setError(`Error reading CSV: ${error.message}`);
      }
    });
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile && droppedFile.type === 'text/csv') {
      handleFileSelect(droppedFile);
    } else {
      setError('Please drop a CSV file');
    }
  };

  const handleImport = async () => {
    if (!file) return;

    const missing = requiredFields[dataView].filter(field => !mapping[field]);
    if (missing.length > 0) {
      setError(`Missing required field mappings: ${missing.join(', ')}`);
      return;
    }

    setIsProcessing(true);
    setProgress(0);
    setError(null);

    Papa.parse(file, {
      header: true,
      complete: async (results) => {
        try {
          const rows = results.data as Record<string, string>[];
          const total = rows.length;
          const BATCH_SIZE = 100;
          const postcodeCache = new Map<string, { latitude: number; longitude: number }>();

          let recordBatch: Record<string, unknown>[] = [];
          let processedCount = 0;
          let skippedCount = 0;

          for (let i = 0; i < rows.length; i++) {
            const row = rows[i];

            const isEmptyRow = requiredFields[dataView].every(field => {
              const value = row[mapping[field]];
              return !value || value.toString().trim() === '';
            });

            if (isEmptyRow) {
              skippedCount++;
              setProgress(Math.round(((i + 1) / total) * 100));
              continue;
            }

            const hasAllRequired = requiredFields[dataView].every(field => {
              const value = row[mapping[field]];
              return value && value.toString().trim() !== '';
            });

            if (!hasAllRequired) {
              const missingFields = requiredFields[dataView].filter(field => {
                const value = row[mapping[field]];
                return !value || value.toString().trim() === '';
              });
              console.warn(`Row ${i + 2} missing required fields: ${missingFields.join(', ')}`);
              skippedCount++;
              setProgress(Math.round(((i + 1) / total) * 100));
              continue;
            }

            const address = row[mapping.address] || '';
            const postcode = row[mapping.postcode] || extractUKPostcode(address);

            let latitude, longitude;
            if (postcode) {
              if (postcodeCache.has(postcode)) {
                const cached = postcodeCache.get(postcode)!;
                latitude = cached.latitude;
                longitude = cached.longitude;
              } else {
                const geocoded = await geocodeUKPostcode(postcode);
                if (geocoded) {
                  latitude = geocoded.latitude;
                  longitude = geocoded.longitude;
                  postcodeCache.set(postcode, { latitude, longitude });
                }
                await new Promise(resolve => setTimeout(resolve, 100));
              }
            }

            let record;
            if (dataView === 'customers') {
              record = {
                name: row[mapping.name],
                email: mapping.email ? row[mapping.email] : null,
                phone: mapping.phone ? row[mapping.phone] : null,
                billing_address: address,
                postcode: postcode,
                latitude: latitude,
                longitude: longitude,
                data_source: 'csv'
              };
            } else if (dataView === 'invoices') {
              record = {
                invoice_number: row[mapping.invoice_number],
                invoice_date: mapping.invoice_date ? row[mapping.invoice_date] : null,
                due_date: mapping.due_date ? row[mapping.due_date] : null,
                total_amount: parseFloat(row[mapping.total_amount]) || 0,
                status: mapping.status ? row[mapping.status] : 'Pending',
                billing_address: address,
                postcode: postcode,
                latitude: latitude,
                longitude: longitude,
                data_source: 'csv',
                metadata: { customer_name: row[mapping.customer_name] }
              };
            } else if (dataView === 'sales_orders') {
              record = {
                order_number: row[mapping.order_number],
                order_date: mapping.order_date ? row[mapping.order_date] : null,
                delivery_date: mapping.delivery_date ? row[mapping.delivery_date] : null,
                total_amount: parseFloat(row[mapping.total_amount]) || 0,
                status: mapping.status ? row[mapping.status] : 'Pending',
                shipping_address: address,
                postcode: postcode,
                latitude: latitude,
                longitude: longitude,
                data_source: 'csv',
                metadata: { customer_name: row[mapping.customer_name] }
              };
            } else if (dataView === 'installs') {
              record = {
                customer_name: row[mapping.customer_name],
                install_date: mapping.install_date ? row[mapping.install_date] : null,
                product_service: mapping.product_service ? row[mapping.product_service] : null,
                technician: mapping.technician ? row[mapping.technician] : null,
                status: mapping.status ? row[mapping.status] : 'Scheduled',
                notes: mapping.notes ? row[mapping.notes] : null,
                address: address,
                postcode: postcode,
                latitude: latitude,
                longitude: longitude,
                data_source: 'csv',
                metadata: {}
              };
            }

            if (record) {
              recordBatch.push(record);
            }

            if (recordBatch.length >= BATCH_SIZE || i === rows.length - 1) {
              if (recordBatch.length > 0) {
                const tableName = dataView === 'customers' ? 'customers'
                  : dataView === 'invoices' ? 'invoices'
                  : dataView === 'sales_orders' ? 'sales_orders'
                  : 'installs';

                const { error: batchError } = await supabase
                  .from(tableName)
                  .insert(recordBatch);

                if (batchError) {
                  throw new Error(`Batch insert failed: ${batchError.message}`);
                }

                processedCount += recordBatch.length;
                recordBatch = [];
              }
            }

            setProgress(Math.round(((i + 1) / total) * 100));
          }

          await supabase.from('sync_logs').insert({
            sync_type: 'csv_upload',
            status: 'success',
            records_synced: processedCount,
            completed_at: new Date().toISOString(),
            metadata: {
              total_rows: total,
              imported: processedCount,
              skipped: skippedCount
            }
          });

          if (skippedCount > 0) {
            alert(`Import complete!\n\nImported: ${processedCount} records\nSkipped: ${skippedCount} rows (empty or missing required fields)\n\nCheck the browser console for details about skipped rows.`);
          }

          onSuccess();
          onClose();
        } catch (err) {
          setError(`Import failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
          setIsProcessing(false);
        }
      }
    });
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-2 md:p-4" style={{ zIndex: 9999 }}>
      <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-4 md:p-6 border-b flex items-center justify-between">
          <h2 className="text-lg md:text-xl font-semibold">Import CSV Data</h2>
          <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 md:p-6 space-y-4 md:space-y-6">
          {!file ? (
            <div
              onDrop={handleDrop}
              onDragOver={(e) => e.preventDefault()}
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-gray-300 rounded-lg p-12 text-center cursor-pointer hover:border-blue-500 hover:bg-blue-50 transition-colors"
            >
              <Upload className="w-12 h-12 mx-auto mb-4 text-gray-400" />
              <p className="text-lg mb-2">Drop CSV file here or click to browse</p>
              <p className="text-sm text-gray-500">Importing: {dataView.replace('_', ' ')}</p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                onChange={(e) => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
                className="hidden"
              />
            </div>
          ) : (
            <>
              <div className="bg-gray-50 p-4 rounded-lg">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <p className="font-medium">{file.name}</p>
                    <p className="text-sm text-gray-500">{previewData.length} rows (preview)</p>
                  </div>
                  <button
                    onClick={() => {
                      setFile(null);
                      setHeaders([]);
                      setPreviewData([]);
                      setMapping({});
                    }}
                    className="text-sm text-blue-600 hover:text-blue-700"
                  >
                    Change file
                  </button>
                </div>

                <div className="space-y-3">
                  <p className="text-sm font-medium">Map your CSV columns:</p>
                  {availableFields[dataView].map((field) => (
                    <div key={field} className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                      <label className="w-full sm:w-40 text-sm font-medium sm:font-normal">
                        {field.replace('_', ' ')}
                        {requiredFields[dataView].includes(field) && (
                          <span className="text-red-500 ml-1">*</span>
                        )}
                      </label>
                      <select
                        value={mapping[field] || ''}
                        onChange={(e) => setMapping({ ...mapping, [field]: e.target.value })}
                        className="flex-1 px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="">-- Select column --</option>
                        {headers.map((header) => (
                          <option key={header} value={header}>
                            {header}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {previewData.length > 0 && (
                <div>
                  <p className="text-sm font-medium mb-2">Preview:</p>
                  <div className="overflow-x-auto border rounded-lg">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50">
                        <tr>
                          {headers.slice(0, 5).map((header) => (
                            <th key={header} className="px-4 py-2 text-left">
                              {header}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {previewData.slice(0, 3).map((row, i) => (
                          <tr key={i} className="border-t">
                            {headers.slice(0, 5).map((header) => (
                              <td key={header} className="px-4 py-2">
                                {row[header]}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {isProcessing && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span>Importing and geocoding...</span>
                    <span>{progress}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-blue-600 h-2 rounded-full transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 p-4 bg-red-50 border border-red-200 rounded-lg">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-red-800">{error}</p>
                </div>
              )}
            </>
          )}
        </div>

        {file && !isProcessing && (
          <div className="p-6 border-t flex gap-3 justify-end">
            <button
              onClick={onClose}
              className="px-4 py-2 border rounded-lg hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              onClick={handleImport}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2"
            >
              <CheckCircle className="w-4 h-4" />
              Import Data
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
