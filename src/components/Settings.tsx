import { useState, useEffect } from 'react';
import { X, Settings as SettingsIcon, Check, AlertCircle, Trash2, Moon, Sun, MapPin } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import type { DataSource, SyncMode, POISettings } from '../types';

interface SettingsProps {
  onClose: () => void;
  poiSettings: POISettings;
  onPOISettingsChange: (settings: POISettings) => void;
}

export function Settings({ onClose, poiSettings, onPOISettingsChange }: SettingsProps) {
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();
  const [activeDataSource, setActiveDataSource] = useState<DataSource>('csv');
  const [syncMode, setSyncMode] = useState<SyncMode>('manual');
  const [syncInterval, setSyncInterval] = useState(24);
  const [isSaving, setIsSaving] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<string>('');
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  const poiTypeOptions = [
    { value: 'amenity=pub', label: 'Pubs' },
    { value: 'amenity=bar', label: 'Bars' },
    { value: 'amenity=nightclub', label: 'Nightclubs' },
    { value: 'amenity=restaurant', label: 'Restaurants' },
    { value: 'shop=convenience', label: 'Convenience Stores' },
    { value: 'shop=supermarket', label: 'Supermarkets' },
    { value: 'shop=general', label: 'General Shops' },
    { value: 'tourism=hotel', label: 'Hotels' },
  ];

  const togglePOIType = (type: string) => {
    const newTypes = poiSettings.types.includes(type)
      ? poiSettings.types.filter(t => t !== type)
      : [...poiSettings.types, type];
    onPOISettingsChange({ ...poiSettings, types: newTypes });
  };

  useEffect(() => {
    if (user) {
      loadSettings();
      checkQuickBooksConnection();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const loadSettings = async () => {
    if (!user) return;

    const { data } = await supabase
      .from('user_settings')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    if (data) {
      setActiveDataSource(data.active_data_source);
      setSyncMode(data.sync_mode);
      setSyncInterval(data.sync_interval_hours);
    }
  };

  const checkQuickBooksConnection = async () => {
    if (!user) return;

    const { data } = await supabase
      .from('quickbooks_connections')
      .select('*')
      .eq('user_id', user.id)
      .eq('is_active', true)
      .maybeSingle();

    if (data) {
      setIsConnected(true);
      setConnectionStatus(`Connected to Realm ID: ${data.realm_id}`);
    } else {
      setIsConnected(false);
      setConnectionStatus('Not connected');
    }
  };

  const handleConnectQuickBooks = () => {
    if (!user) return;

    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
    const clientId = import.meta.env.VITE_QUICKBOOKS_CLIENT_ID;

    if (!clientId) {
      alert('QuickBooks Client ID is not configured. Please add VITE_QUICKBOOKS_CLIENT_ID to your .env file.');
      console.error('Missing VITE_QUICKBOOKS_CLIENT_ID environment variable');
      return;
    }

    if (!supabaseUrl) {
      alert('Supabase URL is not configured. Please add VITE_SUPABASE_URL to your .env file.');
      console.error('Missing VITE_SUPABASE_URL environment variable');
      return;
    }

    const redirectUri = `${supabaseUrl}/functions/v1/quickbooks-oauth-callback`;
    const authUrl = 'https://appcenter.intuit.com/connect/oauth2';

    const params = new URLSearchParams({
      client_id: clientId,
      scope: 'com.intuit.quickbooks.accounting',
      redirect_uri: redirectUri,
      response_type: 'code',
      state: user.id,
    });

    const fullAuthUrl = `${authUrl}?${params.toString()}`;

    console.log('Redirecting to QuickBooks OAuth:', {
      clientId: clientId.substring(0, 10) + '...',
      redirectUri,
      fullUrl: fullAuthUrl
    });

    window.location.href = fullAuthUrl;
  };

  const handleDisconnectQuickBooks = async () => {
    if (!user) return;

    const { error } = await supabase
      .from('quickbooks_connections')
      .update({ is_active: false })
      .eq('user_id', user.id);

    if (!error) {
      setIsConnected(false);
      setConnectionStatus('Disconnected');
    }
  };

  const handleSave = async () => {
    if (!user) return;

    setIsSaving(true);

    const { data: existing } = await supabase
      .from('user_settings')
      .select('id')
      .eq('user_id', user.id)
      .maybeSingle();

    const settings = {
      user_id: user.id,
      active_data_source: activeDataSource,
      sync_mode: syncMode,
      sync_interval_hours: syncInterval,
      updated_at: new Date().toISOString()
    };

    if (existing) {
      await supabase
        .from('user_settings')
        .update(settings)
        .eq('id', existing.id);
    } else {
      await supabase
        .from('user_settings')
        .insert(settings);
    }

    setIsSaving(false);
    onClose();
  };

  const handleClearDatabase = async () => {
    setIsClearing(true);

    try {
      await supabase.from('customers').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      await supabase.from('invoices').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      await supabase.from('sales_orders').delete().neq('id', '00000000-0000-0000-0000-000000000000');

      setShowClearConfirm(false);
      setIsClearing(false);

      window.location.reload();
    } catch (error) {
      console.error('Error clearing database:', error);
      setIsClearing(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4" style={{ zIndex: 9999 }}>
      <div className="bg-white dark:bg-gray-800 rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b dark:border-gray-700 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SettingsIcon className="w-5 h-5 dark:text-gray-200" />
            <h2 className="text-xl font-semibold dark:text-white">Settings</h2>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded">
            <X className="w-5 h-5 dark:text-gray-200" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div>
            <label className="block text-sm font-medium mb-3 dark:text-gray-200">Appearance</label>
            <div className="flex items-center justify-between p-4 border dark:border-gray-700 rounded-lg bg-gray-50 dark:bg-gray-900">
              <div className="flex items-center gap-3">
                {theme === 'dark' ? (
                  <Moon className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                ) : (
                  <Sun className="w-5 h-5 text-yellow-600" />
                )}
                <div>
                  <div className="font-medium dark:text-white">Theme</div>
                  <div className="text-sm text-gray-600 dark:text-gray-400">
                    {theme === 'dark' ? 'Dark mode' : 'Light mode'}
                  </div>
                </div>
              </div>
              <button
                onClick={toggleTheme}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors"
              >
                Switch to {theme === 'dark' ? 'Light' : 'Dark'}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-3 dark:text-gray-200">Active Data Source</label>
            <div className="space-y-2">
              <label className="flex items-center gap-3 p-3 border dark:border-gray-700 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700">
                <input
                  type="radio"
                  name="dataSource"
                  value="csv"
                  checked={activeDataSource === 'csv'}
                  onChange={(e) => setActiveDataSource(e.target.value as DataSource)}
                  className="w-4 h-4"
                />
                <div>
                  <div className="font-medium dark:text-white">CSV Import Only</div>
                  <div className="text-sm text-gray-600 dark:text-gray-400">Use manually uploaded CSV files</div>
                </div>
              </label>

              <label className="flex items-center gap-3 p-3 border dark:border-gray-700 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700">
                <input
                  type="radio"
                  name="dataSource"
                  value="quickbooks"
                  checked={activeDataSource === 'quickbooks'}
                  onChange={(e) => setActiveDataSource(e.target.value as DataSource)}
                  className="w-4 h-4"
                />
                <div>
                  <div className="font-medium dark:text-white">QuickBooks Only</div>
                  <div className="text-sm text-gray-600 dark:text-gray-400">Sync data from QuickBooks account</div>
                </div>
              </label>

              <label className="flex items-center gap-3 p-3 border dark:border-gray-700 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700">
                <input
                  type="radio"
                  name="dataSource"
                  value="both"
                  checked={activeDataSource === 'both'}
                  onChange={(e) => setActiveDataSource(e.target.value as DataSource)}
                  className="w-4 h-4"
                />
                <div>
                  <div className="font-medium dark:text-white">Both Sources</div>
                  <div className="text-sm text-gray-600 dark:text-gray-400">Combine CSV and QuickBooks data</div>
                </div>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-3 dark:text-gray-200">QuickBooks Sync Mode</label>
            <div className="space-y-2">
              <label className="flex items-center gap-3 p-3 border dark:border-gray-700 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700">
                <input
                  type="radio"
                  name="syncMode"
                  value="manual"
                  checked={syncMode === 'manual'}
                  onChange={(e) => setSyncMode(e.target.value as SyncMode)}
                  className="w-4 h-4"
                />
                <div>
                  <div className="font-medium dark:text-white">Manual</div>
                  <div className="text-sm text-gray-600 dark:text-gray-400">Sync only when refresh button is clicked</div>
                </div>
              </label>

              <label className="flex items-center gap-3 p-3 border dark:border-gray-700 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700">
                <input
                  type="radio"
                  name="syncMode"
                  value="realtime"
                  checked={syncMode === 'realtime'}
                  onChange={(e) => setSyncMode(e.target.value as SyncMode)}
                  className="w-4 h-4"
                />
                <div>
                  <div className="font-medium dark:text-white">Real-time</div>
                  <div className="text-sm text-gray-600 dark:text-gray-400">Fetch fresh data on every page load</div>
                </div>
              </label>

              <label className="flex items-center gap-3 p-3 border dark:border-gray-700 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700">
                <input
                  type="radio"
                  name="syncMode"
                  value="scheduled"
                  checked={syncMode === 'scheduled'}
                  onChange={(e) => setSyncMode(e.target.value as SyncMode)}
                  className="w-4 h-4"
                />
                <div>
                  <div className="font-medium dark:text-white">Scheduled</div>
                  <div className="text-sm text-gray-600 dark:text-gray-400">Automatic sync at regular intervals</div>
                </div>
              </label>
            </div>
          </div>

          {syncMode === 'scheduled' && (
            <div>
              <label className="block text-sm font-medium mb-2 dark:text-gray-200">Sync Interval (hours)</label>
              <input
                type="number"
                min="1"
                max="168"
                value={syncInterval}
                onChange={(e) => setSyncInterval(parseInt(e.target.value))}
                className="w-full px-3 py-2 border dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-900 dark:text-white"
              />
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                How often to automatically sync (1-168 hours)
              </p>
            </div>
          )}

          <div className="border-t dark:border-gray-700 pt-6">
            <div className="flex items-center gap-2 mb-3">
              <MapPin className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <label className="block text-sm font-medium dark:text-gray-200">Find Potential Customers</label>
            </div>

            <div className="space-y-4">
              <label className="flex items-center gap-3 p-3 border dark:border-gray-700 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700">
                <input
                  type="checkbox"
                  checked={poiSettings.enabled}
                  onChange={(e) => onPOISettingsChange({ ...poiSettings, enabled: e.target.checked })}
                  className="w-4 h-4"
                />
                <div>
                  <div className="font-medium dark:text-white">Show Potential Customers on Map</div>
                  <div className="text-sm text-gray-600 dark:text-gray-400">Display nearby businesses based on selected types</div>
                </div>
              </label>

              {poiSettings.enabled && (
                <>
                  <div>
                    <label className="block text-sm font-medium mb-2 dark:text-gray-200">
                      Search Radius: {poiSettings.radius} km
                    </label>
                    <input
                      type="range"
                      min="1"
                      max="20"
                      value={poiSettings.radius}
                      onChange={(e) => onPOISettingsChange({ ...poiSettings, radius: parseInt(e.target.value) })}
                      className="w-full"
                    />
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                      Search for businesses within this radius of your existing customers
                    </p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-2 dark:text-gray-200">Business Types</label>
                    <div className="grid grid-cols-2 gap-2">
                      {poiTypeOptions.map(option => (
                        <label
                          key={option.value}
                          className="flex items-center gap-2 p-2 border dark:border-gray-700 rounded cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700"
                        >
                          <input
                            type="checkbox"
                            checked={poiSettings.types.includes(option.value)}
                            onChange={() => togglePOIType(option.value)}
                            className="w-4 h-4"
                          />
                          <span className="text-sm dark:text-gray-200">{option.label}</span>
                        </label>
                      ))}
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-2">
                      Select which types of businesses to show on the map
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="border-t dark:border-gray-700 pt-6">
            <label className="block text-sm font-medium mb-3 dark:text-gray-200">QuickBooks Connection</label>

            <div className={`p-4 rounded-lg border ${isConnected ? 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800' : 'bg-gray-50 dark:bg-gray-900 border-gray-200 dark:border-gray-700'}`}>
              <div className="flex items-center gap-2 mb-2">
                {isConnected ? (
                  <>
                    <Check className="w-5 h-5 text-green-600 dark:text-green-400" />
                    <span className="font-medium text-green-900 dark:text-green-300">Connected</span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-5 h-5 text-gray-600 dark:text-gray-400" />
                    <span className="font-medium text-gray-900 dark:text-gray-200">Not Connected</span>
                  </>
                )}
              </div>
              <p className="text-sm text-gray-700 dark:text-gray-300 mb-3">{connectionStatus}</p>

              {isConnected ? (
                <button
                  onClick={handleDisconnectQuickBooks}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm"
                >
                  Disconnect QuickBooks
                </button>
              ) : (
                <button
                  onClick={handleConnectQuickBooks}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm"
                >
                  Connect QuickBooks
                </button>
              )}
            </div>

            <div className="mt-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
              <p className="text-sm text-blue-800 dark:text-blue-300">
                <strong>Setup Required:</strong> Before connecting, you need to:
              </p>
              <ol className="text-sm text-blue-800 dark:text-blue-300 mt-2 ml-4 list-decimal space-y-1">
                <li>Create a QuickBooks Developer account</li>
                <li>Create an app in the QuickBooks Developer dashboard</li>
                <li>Add your Client ID to the .env file as VITE_QUICKBOOKS_CLIENT_ID</li>
                <li>Add your Client Secret as QUICKBOOKS_CLIENT_SECRET</li>
                <li>Set redirect URI in QuickBooks to: {import.meta.env.VITE_SUPABASE_URL}/functions/v1/quickbooks-oauth-callback</li>
              </ol>
            </div>
          </div>

          <div className="border-t dark:border-gray-700 pt-6">
            <label className="block text-sm font-medium mb-3 text-red-600 dark:text-red-400">Danger Zone</label>
            <div className="border-2 border-red-200 dark:border-red-800 rounded-lg p-4 bg-red-50 dark:bg-red-900/20">
              <div className="flex items-start gap-3">
                <Trash2 className="w-5 h-5 text-red-600 dark:text-red-400 mt-0.5" />
                <div className="flex-1">
                  <h3 className="font-medium text-red-900 dark:text-red-300 mb-1">Clear All Data</h3>
                  <p className="text-sm text-red-800 dark:text-red-400 mb-3">
                    This will permanently delete all customers, invoices, and sales orders from the database. This action cannot be undone.
                  </p>
                  <button
                    onClick={() => setShowClearConfirm(true)}
                    className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm font-medium"
                  >
                    Clear Database
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="p-6 border-t dark:border-gray-700 flex gap-3 justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 border dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 dark:text-gray-200"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {isSaving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>

      {showClearConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4" style={{ zIndex: 10000 }}>
          <div className="bg-white dark:bg-gray-800 rounded-lg max-w-md w-full p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2 bg-red-100 dark:bg-red-900/30 rounded-full">
                <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Confirm Database Clear</h3>
            </div>

            <p className="text-gray-700 dark:text-gray-300 mb-6">
              Are you sure you want to delete all data? This will permanently remove:
            </p>

            <ul className="list-disc ml-6 mb-6 text-gray-700 dark:text-gray-300 space-y-1">
              <li>All customer records</li>
              <li>All invoice records</li>
              <li>All sales order records</li>
            </ul>

            <p className="text-red-600 dark:text-red-400 font-medium mb-6">
              This action cannot be undone!
            </p>

            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowClearConfirm(false)}
                disabled={isClearing}
                className="px-4 py-2 border dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 dark:text-gray-200"
              >
                Cancel
              </button>
              <button
                onClick={handleClearDatabase}
                disabled={isClearing}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
              >
                {isClearing ? 'Clearing...' : 'Yes, Clear Database'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
