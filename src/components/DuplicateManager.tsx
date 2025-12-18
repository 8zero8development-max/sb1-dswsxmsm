import { useState, useEffect } from 'react';
import { X, Users, AlertCircle, Trash2, Check } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { Customer } from '../types';

interface DuplicateGroup {
  customer_ids: string[];
  names: string[];
  emails: string[];
  phones: string[];
  postcodes: string[];
  data_sources: string[];
  match_reason: string;
  confidence: number;
}

interface DuplicateManagerProps {
  onClose: () => void;
  onMergeComplete: () => void;
}

export function DuplicateManager({ onClose, onMergeComplete }: DuplicateManagerProps) {
  const [duplicateGroups, setDuplicateGroups] = useState<DuplicateGroup[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedGroups, setSelectedGroups] = useState<Set<number>>(new Set());
  const [isMerging, setIsMerging] = useState(false);
  const [customers, setCustomers] = useState<Map<string, Customer>>(new Map());

  useEffect(() => {
    loadDuplicates();
  }, []);

  const loadDuplicates = async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase.rpc('find_duplicate_customers');

      if (error) throw error;

      setDuplicateGroups(data || []);

      const allCustomerIds = (data || []).flatMap((g: DuplicateGroup) => g.customer_ids);
      const uniqueIds = [...new Set(allCustomerIds)];

      if (uniqueIds.length > 0) {
        const { data: customerData } = await supabase
          .from('customers')
          .select('*')
          .in('id', uniqueIds);

        const customerMap = new Map<string, Customer>();
        (customerData || []).forEach((c: Customer) => {
          customerMap.set(c.id, c);
        });
        setCustomers(customerMap);
      }
    } catch (error) {
      console.error('Error loading duplicates:', error);
    }
    setIsLoading(false);
  };

  const handleMerge = async (groupIndex: number, primaryId: string, duplicateIds: string[]) => {
    setIsMerging(true);
    try {
      const { error } = await supabase.rpc('merge_customers', {
        primary_customer_id: primaryId,
        duplicate_customer_ids: duplicateIds
      });

      if (error) throw error;

      await loadDuplicates();
      onMergeComplete();
    } catch (error) {
      console.error('Error merging customers:', error);
      alert('Failed to merge customers. Please try again.');
    }
    setIsMerging(false);
  };

  const getConfidenceColor = (confidence: number) => {
    if (confidence >= 0.9) return 'text-red-600 bg-red-50 border-red-200';
    if (confidence >= 0.8) return 'text-orange-600 bg-orange-50 border-orange-200';
    return 'text-yellow-600 bg-yellow-50 border-yellow-200';
  };

  const getConfidenceLabel = (confidence: number) => {
    if (confidence >= 0.9) return 'High';
    if (confidence >= 0.8) return 'Medium';
    return 'Low';
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999] p-4">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-6xl w-full max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-6 border-b dark:border-gray-700">
          <div className="flex items-center gap-3">
            <Users className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            <div>
              <h2 className="text-xl font-semibold dark:text-white">Duplicate Customer Manager</h2>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Review and merge duplicate customer records
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 dark:text-gray-400" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-center">
                <div className="w-12 h-12 border-4 border-blue-500/30 border-t-blue-500 rounded-full animate-spin mx-auto mb-4"></div>
                <p className="text-gray-600 dark:text-gray-400">Scanning for duplicates...</p>
              </div>
            </div>
          ) : duplicateGroups.length === 0 ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-center">
                <Check className="w-16 h-16 mx-auto mb-4 text-green-500" />
                <h3 className="text-xl font-semibold mb-2 dark:text-white">No duplicates found</h3>
                <p className="text-gray-600 dark:text-gray-400">
                  Your customer database is clean!
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {duplicateGroups.map((group, groupIndex) => (
                <DuplicateGroupCard
                  key={groupIndex}
                  group={group}
                  customers={customers}
                  onMerge={handleMerge}
                  groupIndex={groupIndex}
                  isMerging={isMerging}
                  getConfidenceColor={getConfidenceColor}
                  getConfidenceLabel={getConfidenceLabel}
                />
              ))}
            </div>
          )}
        </div>

        <div className="p-6 border-t dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
          <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
            <AlertCircle className="w-4 h-4" />
            <span>
              Found {duplicateGroups.length} potential duplicate{duplicateGroups.length !== 1 ? 's' : ''}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

interface DuplicateGroupCardProps {
  group: DuplicateGroup;
  customers: Map<string, Customer>;
  onMerge: (groupIndex: number, primaryId: string, duplicateIds: string[]) => Promise<void>;
  groupIndex: number;
  isMerging: boolean;
  getConfidenceColor: (confidence: number) => string;
  getConfidenceLabel: (confidence: number) => string;
}

function DuplicateGroupCard({
  group,
  customers,
  onMerge,
  groupIndex,
  isMerging,
  getConfidenceColor,
  getConfidenceLabel
}: DuplicateGroupCardProps) {
  const [selectedPrimary, setSelectedPrimary] = useState<string | null>(null);
  const [showMergeConfirm, setShowMergeConfirm] = useState(false);

  const handleMergeClick = () => {
    if (!selectedPrimary) {
      alert('Please select which customer record to keep.');
      return;
    }
    setShowMergeConfirm(true);
  };

  const confirmMerge = async () => {
    if (!selectedPrimary) return;

    const duplicateIds = group.customer_ids.filter(id => id !== selectedPrimary);
    await onMerge(groupIndex, selectedPrimary, duplicateIds);
    setShowMergeConfirm(false);
  };

  return (
    <div className={`border rounded-lg p-4 ${getConfidenceColor(group.confidence)}`}>
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="font-semibold">Match Confidence:</span>
            <span className="px-2 py-1 text-xs font-medium rounded">
              {getConfidenceLabel(group.confidence)} ({(group.confidence * 100).toFixed(0)}%)
            </span>
          </div>
          <div className="text-sm">
            <span className="font-medium">Reason:</span> {group.match_reason}
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {group.customer_ids.map((id, idx) => {
          const customer = customers.get(id);
          if (!customer) return null;

          return (
            <div
              key={id}
              className={`bg-white dark:bg-gray-800 rounded-lg p-4 border-2 transition-all ${
                selectedPrimary === id
                  ? 'border-blue-500 shadow-md'
                  : 'border-gray-200 dark:border-gray-700'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <input
                      type="radio"
                      name={`primary-${groupIndex}`}
                      checked={selectedPrimary === id}
                      onChange={() => setSelectedPrimary(id)}
                      className="w-4 h-4 text-blue-600"
                    />
                    <div>
                      <h4 className="font-semibold text-lg dark:text-white">{customer.name}</h4>
                      <span className={`text-xs px-2 py-1 rounded ${
                        customer.data_source === 'csv'
                          ? 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
                          : 'bg-blue-200 dark:bg-blue-900 text-blue-700 dark:text-blue-300'
                      }`}>
                        {customer.data_source.toUpperCase()}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-sm ml-7">
                    {customer.email && (
                      <div>
                        <span className="text-gray-600 dark:text-gray-400">Email:</span>{' '}
                        <span className="dark:text-gray-200">{customer.email}</span>
                      </div>
                    )}
                    {customer.phone && (
                      <div>
                        <span className="text-gray-600 dark:text-gray-400">Phone:</span>{' '}
                        <span className="dark:text-gray-200">{customer.phone}</span>
                      </div>
                    )}
                    {customer.postcode && (
                      <div>
                        <span className="text-gray-600 dark:text-gray-400">Postcode:</span>{' '}
                        <span className="dark:text-gray-200">{customer.postcode}</span>
                      </div>
                    )}
                    {customer.billing_address && (
                      <div className="col-span-2">
                        <span className="text-gray-600 dark:text-gray-400">Address:</span>{' '}
                        <span className="dark:text-gray-200">{customer.billing_address}</span>
                      </div>
                    )}
                    <div className="col-span-2 text-xs text-gray-500 dark:text-gray-500">
                      Created: {new Date(customer.created_at).toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-between">
        <p className="text-sm text-gray-700 dark:text-gray-300">
          Select the customer record you want to keep, then click merge.
        </p>
        <button
          onClick={handleMergeClick}
          disabled={!selectedPrimary || isMerging}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <Trash2 className="w-4 h-4" />
          Merge Duplicates
        </button>
      </div>

      {showMergeConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[10000]">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 max-w-md shadow-xl">
            <h3 className="text-lg font-semibold mb-2 dark:text-white">Confirm Merge</h3>
            <p className="text-gray-600 dark:text-gray-400 mb-4">
              This will keep the selected customer record and delete the others. All related invoices and orders will be reassigned to the kept customer. This action cannot be undone.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowMergeConfirm(false)}
                className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 dark:text-gray-200"
              >
                Cancel
              </button>
              <button
                onClick={confirmMerge}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
              >
                Confirm Merge
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
