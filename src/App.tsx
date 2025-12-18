import { useState, useEffect } from 'react';
import { MapPin, Upload, Download, Settings as SettingsIcon, RefreshCw, Filter, HelpCircle, LogOut, Users, Menu, X } from 'lucide-react';
import { MapView } from './components/MapView';
import { CSVImport } from './components/CSVImport';
import { Settings } from './components/Settings';
import { HelpModal } from './components/HelpModal';
import { DuplicateManager } from './components/DuplicateManager';
import { POIList } from './components/POIList';
import { supabase } from './lib/supabase';
import { useAuth } from './contexts/AuthContext';
import type { Customer, Invoice, SalesOrder, Install, DataView, MapLocation, FilterOptions, POI, POISettings } from './types';

function App() {
  const { signOut } = useAuth();
  const [dataView, setDataView] = useState<DataView>('customers');
  const [locations, setLocations] = useState<MapLocation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCSVImport, setShowCSVImport] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [showDuplicates, setShowDuplicates] = useState(false);
  const [showSidebar, setShowSidebar] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [showPOIList, setShowPOIList] = useState(false);

  const [filters, setFilters] = useState<FilterOptions>({
    dataSource: 'both',
    dataView: 'customers',
    dateFrom: '',
    dateTo: '',
    minAmount: undefined,
    maxAmount: undefined,
    status: '',
    postcodeArea: '',
    searchQuery: ''
  });

  const [stats, setStats] = useState({
    totalRecords: 0,
    totalAmount: 0,
    csvCount: 0,
    quickbooksCount: 0
  });

  const [lastSync, setLastSync] = useState<string | null>(null);

  const [pois, setPois] = useState<POI[]>([]);
  const [isFetchingPOIs, setIsFetchingPOIs] = useState(false);
  const [currentMapBounds, setCurrentMapBounds] = useState<{ south: number; west: number; north: number; east: number } | null>(null);
  const [poiSettings, setPOISettings] = useState<POISettings>(() => {
    const saved = localStorage.getItem('poiSettings');
    return saved ? JSON.parse(saved) : {
      enabled: false,
      radius: 5,
      types: ['amenity=pub', 'amenity=restaurant', 'shop=convenience']
    };
  });

  useEffect(() => {
    loadData();
    loadLastSync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataView, filters]);

  useEffect(() => {
    localStorage.setItem('poiSettings', JSON.stringify(poiSettings));
  }, [poiSettings]);

  useEffect(() => {
    if (!poiSettings.enabled) {
      setPois([]);
      setShowPOIList(false);
    }
  }, [poiSettings.enabled]);

  const loadLastSync = async () => {
    const { data } = await supabase
      .from('sync_logs')
      .select('completed_at')
      .eq('status', 'success')
      .order('completed_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (data?.completed_at) {
      setLastSync(data.completed_at);
    }
  };

  const syncQuickBooks = async () => {
    try {
      const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/quickbooks-sync`;
      const headers = {
        'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      };

      await fetch(apiUrl, {
        method: 'POST',
        headers
      });
    } catch (error) {
      console.error('QuickBooks sync failed:', error);
    }
  };

  const fetchPOIs = async () => {
    if (!currentMapBounds || isFetchingPOIs) return;

    setIsFetchingPOIs(true);

    try {
      let bounds = { ...currentMapBounds };

      const latRange = bounds.north - bounds.south;
      const lonRange = bounds.east - bounds.west;
      const area = latRange * lonRange;

      if (area > 0.04) {
        console.warn('Search area too large, limiting to center region');
        const centerLat = (bounds.south + bounds.north) / 2;
        const centerLon = (bounds.west + bounds.east) / 2;
        const limitedDelta = 0.05;
        bounds = {
          south: centerLat - limitedDelta,
          west: centerLon - limitedDelta,
          north: centerLat + limitedDelta,
          east: centerLon + limitedDelta
        };
      }

      const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/find-pois`;
      const headers = {
        'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      };

      console.log('Fetching POIs with bounds:', bounds);
      console.log('POI types:', poiSettings.types);

      const response = await fetch(apiUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          bounds,
          types: poiSettings.types
        })
      });

      if (!response.ok) {
        console.error('POI fetch failed:', response.status, response.statusText);
        const errorText = await response.text();
        console.error('Error details:', errorText);
        setIsFetchingPOIs(false);
        return;
      }

      const data = await response.json();
      console.log('POIs received:', data.pois?.length || 0);
      if (data.pois) {
        setPois(data.pois);
        setShowPOIList(true);
      }
    } catch (error) {
      console.error('Failed to fetch POIs:', error);
    } finally {
      setIsFetchingPOIs(false);
    }
  };

  const loadData = async () => {
    setIsLoading(true);

    try {
      if (dataView === 'customers') {
        const BATCH_SIZE = 1000;
        let allData: Customer[] = [];
        let from = 0;
        let hasMore = true;

        while (hasMore) {
          let query = supabase
            .from('customers')
            .select('*')
            .not('latitude', 'is', null)
            .not('longitude', 'is', null);

          if (filters.dataSource === 'csv') {
            query = query.eq('data_source', 'csv');
          } else if (filters.dataSource === 'quickbooks') {
            query = query.eq('data_source', 'quickbooks');
          }

          if (filters.searchQuery) {
            query = query.ilike('name', `%${filters.searchQuery}%`);
          }

          if (filters.postcodeArea) {
            query = query.ilike('postcode', `${filters.postcodeArea}%`);
          }

          query = query.range(from, from + BATCH_SIZE - 1);

          const { data, error } = await query;

          if (error) throw error;

          if (data && data.length > 0) {
            allData = [...allData, ...data as Customer[]];
            from += BATCH_SIZE;
            hasMore = data.length === BATCH_SIZE;
          } else {
            hasMore = false;
          }
        }

        const mappedLocations: MapLocation[] = allData.map(c => ({
          id: c.id,
          name: c.name,
          postcode: c.postcode,
          latitude: c.latitude!,
          longitude: c.longitude!,
          type: 'customers',
          data_source: c.data_source,
          address: c.billing_address,
          email: c.email,
          phone: c.phone
        }));

        setLocations(mappedLocations);
        setStats({
          totalRecords: allData.length,
          totalAmount: 0,
          csvCount: allData.filter(d => d.data_source === 'csv').length,
          quickbooksCount: allData.filter(d => d.data_source === 'quickbooks').length
        });

      } else if (dataView === 'invoices') {
        const BATCH_SIZE = 1000;
        let allData: Invoice[] = [];
        let from = 0;
        let hasMore = true;

        while (hasMore) {
          let query = supabase
            .from('invoices')
            .select('*')
            .not('latitude', 'is', null)
            .not('longitude', 'is', null);

          if (filters.dataSource === 'csv') {
            query = query.eq('data_source', 'csv');
          } else if (filters.dataSource === 'quickbooks') {
            query = query.eq('data_source', 'quickbooks');
          }

          if (filters.dateFrom) {
            query = query.gte('invoice_date', filters.dateFrom);
          }

          if (filters.dateTo) {
            query = query.lte('invoice_date', filters.dateTo);
          }

          if (filters.minAmount !== undefined) {
            query = query.gte('total_amount', filters.minAmount);
          }

          if (filters.maxAmount !== undefined) {
            query = query.lte('total_amount', filters.maxAmount);
          }

          if (filters.status) {
            query = query.eq('status', filters.status);
          }

          if (filters.postcodeArea) {
            query = query.ilike('postcode', `${filters.postcodeArea}%`);
          }

          query = query.range(from, from + BATCH_SIZE - 1);

          const { data, error } = await query;

          if (error) throw error;

          if (data && data.length > 0) {
            allData = [...allData, ...data as Invoice[]];
            from += BATCH_SIZE;
            hasMore = data.length === BATCH_SIZE;
          } else {
            hasMore = false;
          }
        }

        const mappedLocations: MapLocation[] = allData.map(i => ({
          id: i.id,
          name: i.metadata?.customer_name || i.invoice_number || 'Invoice',
          postcode: i.postcode,
          latitude: i.latitude!,
          longitude: i.longitude!,
          type: 'invoices',
          data_source: i.data_source,
          amount: i.total_amount,
          status: i.status,
          date: i.invoice_date,
          address: i.billing_address
        }));

        setLocations(mappedLocations);

        const totalAmount = allData.reduce((sum, d) => sum + (d.total_amount || 0), 0);
        setStats({
          totalRecords: allData.length,
          totalAmount,
          csvCount: allData.filter(d => d.data_source === 'csv').length,
          quickbooksCount: allData.filter(d => d.data_source === 'quickbooks').length
        });

      } else if (dataView === 'sales_orders') {
        const BATCH_SIZE = 1000;
        let allData: SalesOrder[] = [];
        let from = 0;
        let hasMore = true;

        while (hasMore) {
          let query = supabase
            .from('sales_orders')
            .select('*')
            .not('latitude', 'is', null)
            .not('longitude', 'is', null);

          if (filters.dataSource === 'csv') {
            query = query.eq('data_source', 'csv');
          } else if (filters.dataSource === 'quickbooks') {
            query = query.eq('data_source', 'quickbooks');
          }

          if (filters.dateFrom) {
            query = query.gte('order_date', filters.dateFrom);
          }

          if (filters.dateTo) {
            query = query.lte('order_date', filters.dateTo);
          }

          if (filters.minAmount !== undefined) {
            query = query.gte('total_amount', filters.minAmount);
          }

          if (filters.maxAmount !== undefined) {
            query = query.lte('total_amount', filters.maxAmount);
          }

          if (filters.status) {
            query = query.eq('status', filters.status);
          }

          if (filters.postcodeArea) {
            query = query.ilike('postcode', `${filters.postcodeArea}%`);
          }

          query = query.range(from, from + BATCH_SIZE - 1);

          const { data, error } = await query;

          if (error) throw error;

          if (data && data.length > 0) {
            allData = [...allData, ...data as SalesOrder[]];
            from += BATCH_SIZE;
            hasMore = data.length === BATCH_SIZE;
          } else {
            hasMore = false;
          }
        }

        const mappedLocations: MapLocation[] = allData.map(o => ({
          id: o.id,
          name: o.metadata?.customer_name || o.order_number || 'Order',
          postcode: o.postcode,
          latitude: o.latitude!,
          longitude: o.longitude!,
          type: 'sales_orders',
          data_source: o.data_source,
          amount: o.total_amount,
          status: o.status,
          date: o.order_date,
          address: o.shipping_address
        }));

        setLocations(mappedLocations);

        const totalAmount = allData.reduce((sum, d) => sum + (d.total_amount || 0), 0);
        setStats({
          totalRecords: allData.length,
          totalAmount,
          csvCount: allData.filter(d => d.data_source === 'csv').length,
          quickbooksCount: allData.filter(d => d.data_source === 'quickbooks').length
        });

      } else if (dataView === 'installs') {
        const BATCH_SIZE = 1000;
        let allData: Install[] = [];
        let from = 0;
        let hasMore = true;

        while (hasMore) {
          let query = supabase
            .from('installs')
            .select('*')
            .not('latitude', 'is', null)
            .not('longitude', 'is', null);

          if (filters.dataSource === 'csv') {
            query = query.eq('data_source', 'csv');
          } else if (filters.dataSource === 'quickbooks') {
            query = query.eq('data_source', 'quickbooks');
          }

          if (filters.dateFrom) {
            query = query.gte('install_date', filters.dateFrom);
          }

          if (filters.dateTo) {
            query = query.lte('install_date', filters.dateTo);
          }

          if (filters.status) {
            query = query.eq('status', filters.status);
          }

          if (filters.postcodeArea) {
            query = query.ilike('postcode', `${filters.postcodeArea}%`);
          }

          if (filters.searchQuery) {
            query = query.or(`customer_name.ilike.%${filters.searchQuery}%,product_service.ilike.%${filters.searchQuery}%,technician.ilike.%${filters.searchQuery}%`);
          }

          query = query.range(from, from + BATCH_SIZE - 1);

          const { data, error } = await query;

          if (error) throw error;

          if (data && data.length > 0) {
            allData = [...allData, ...data as Install[]];
            from += BATCH_SIZE;
            hasMore = data.length === BATCH_SIZE;
          } else {
            hasMore = false;
          }
        }

        const mappedLocations: MapLocation[] = allData.map(i => ({
          id: i.id,
          name: i.customer_name,
          postcode: i.postcode,
          latitude: i.latitude!,
          longitude: i.longitude!,
          type: 'installs',
          data_source: i.data_source,
          status: i.status,
          date: i.install_date,
          address: i.address
        }));

        setLocations(mappedLocations);
        setStats({
          totalRecords: allData.length,
          totalAmount: 0,
          csvCount: allData.filter(d => d.data_source === 'csv').length,
          quickbooksCount: allData.filter(d => d.data_source === 'quickbooks').length
        });
      }
    } catch (error) {
      console.error('Error loading data:', error);
    }

    setIsLoading(false);
  };

  const handleExportCSV = () => {
    if (locations.length === 0) return;

    const headers = ['Name', 'Postcode', 'Latitude', 'Longitude', 'Type', 'Source', 'Amount', 'Status', 'Date'];
    const rows = locations.map(loc => [
      loc.name,
      loc.postcode || '',
      loc.latitude,
      loc.longitude,
      loc.type,
      loc.data_source,
      loc.amount || '',
      loc.status || '',
      loc.date || ''
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${dataView}-export-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-screen flex flex-col bg-slate-50 dark:bg-gray-900">
      <header className="bg-white dark:bg-gray-800 border-b dark:border-gray-700 shadow-sm">
        <div className="px-3 md:px-6 py-3 md:py-4">
          <div className="flex items-center justify-between mb-3 md:mb-4">
            <div className="flex items-center gap-2 md:gap-3">
              <img src="/5c200626-2df2-41c3-9cd7-afc11d15b1c5.png" alt="Logo" className="w-6 h-6 md:w-8 md:h-8" />
              <div>
                <h1 className="text-lg md:text-2xl font-bold text-gray-900 dark:text-white">Mapping Dashboard</h1>
                <p className="text-xs md:text-sm text-gray-600 dark:text-gray-400 hidden sm:block">Remember Alex is a Genius</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowMobileMenu(!showMobileMenu)}
                className="md:hidden p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors dark:text-gray-200"
                title="Menu"
              >
                {showMobileMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>

              <div className="hidden md:flex items-center gap-2">
                {lastSync && (
                  <span className="text-xs lg:text-sm text-gray-600 dark:text-gray-400 mr-2 hidden lg:block">
                    Last sync: {new Date(lastSync).toLocaleString()}
                  </span>
                )}
                <button
                  onClick={async () => {
                    await syncQuickBooks();
                    await loadData();
                    await loadLastSync();
                  }}
                  className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors dark:text-gray-200"
                  title="Refresh data"
                >
                  <RefreshCw className="w-5 h-5" />
                </button>
                {dataView === 'customers' && (
                  <button
                    onClick={() => setShowDuplicates(true)}
                    className="flex items-center gap-2 px-3 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors text-sm"
                    title="Find and merge duplicate customers"
                  >
                    <Users className="w-4 h-4" />
                    <span className="hidden lg:inline">Duplicates</span>
                  </button>
                )}
                <button
                  onClick={() => setShowCSVImport(true)}
                  className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm"
                >
                  <Upload className="w-4 h-4" />
                  <span className="hidden lg:inline">Import</span>
                </button>
                <button
                  onClick={handleExportCSV}
                  disabled={locations.length === 0}
                  className="flex items-center gap-2 px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors disabled:opacity-50 dark:text-gray-200 text-sm"
                >
                  <Download className="w-4 h-4" />
                  <span className="hidden lg:inline">Export</span>
                </button>
                <button
                  onClick={() => setShowSettings(true)}
                  className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors dark:text-gray-200"
                  title="Settings"
                >
                  <SettingsIcon className="w-5 h-5" />
                </button>
                <button
                  onClick={() => setShowHelp(true)}
                  className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors dark:text-gray-200"
                  title="Help"
                >
                  <HelpCircle className="w-5 h-5" />
                </button>
                <button
                  onClick={signOut}
                  className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors dark:text-gray-200"
                  title="Sign Out"
                >
                  <LogOut className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          {showMobileMenu && (
            <div className="md:hidden pb-3 border-t dark:border-gray-700 pt-3 space-y-2">
              <button
                onClick={async () => {
                  await syncQuickBooks();
                  await loadData();
                  await loadLastSync();
                  setShowMobileMenu(false);
                }}
                className="w-full flex items-center gap-2 px-4 py-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors dark:text-gray-200 text-left"
              >
                <RefreshCw className="w-5 h-5" />
                <span>Refresh Data</span>
              </button>
              {dataView === 'customers' && (
                <button
                  onClick={() => {
                    setShowDuplicates(true);
                    setShowMobileMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
                >
                  <Users className="w-5 h-5" />
                  <span>Find Duplicates</span>
                </button>
              )}
              <button
                onClick={() => {
                  setShowCSVImport(true);
                  setShowMobileMenu(false);
                }}
                className="w-full flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                <Upload className="w-5 h-5" />
                <span>Import CSV</span>
              </button>
              <button
                onClick={() => {
                  handleExportCSV();
                  setShowMobileMenu(false);
                }}
                disabled={locations.length === 0}
                className="w-full flex items-center gap-2 px-4 py-2 border border-gray-300 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors disabled:opacity-50 dark:text-gray-200"
              >
                <Download className="w-5 h-5" />
                <span>Export Data</span>
              </button>
              <button
                onClick={() => {
                  setShowSettings(true);
                  setShowMobileMenu(false);
                }}
                className="w-full flex items-center gap-2 px-4 py-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors dark:text-gray-200 text-left"
              >
                <SettingsIcon className="w-5 h-5" />
                <span>Settings</span>
              </button>
              <button
                onClick={() => {
                  setShowHelp(true);
                  setShowMobileMenu(false);
                }}
                className="w-full flex items-center gap-2 px-4 py-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors dark:text-gray-200 text-left"
              >
                <HelpCircle className="w-5 h-5" />
                <span>Help</span>
              </button>
              <button
                onClick={() => {
                  setShowSidebar(!showSidebar);
                  setShowMobileMenu(false);
                }}
                className="w-full flex items-center gap-2 px-4 py-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors dark:text-gray-200 text-left"
              >
                <MapPin className="w-5 h-5" />
                <span>Toggle Statistics</span>
              </button>
              <button
                onClick={signOut}
                className="w-full flex items-center gap-2 px-4 py-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors dark:text-gray-200 text-left"
              >
                <LogOut className="w-5 h-5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4">
            <div className="flex gap-1 sm:gap-2 w-full sm:w-auto overflow-x-auto">
              <button
                onClick={() => setDataView('customers')}
                className={`px-3 md:px-4 py-2 rounded-lg font-medium transition-colors text-sm whitespace-nowrap ${
                  dataView === 'customers'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
              >
                Customers
              </button>
              <button
                onClick={() => setDataView('invoices')}
                className={`px-3 md:px-4 py-2 rounded-lg font-medium transition-colors text-sm whitespace-nowrap ${
                  dataView === 'invoices'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
              >
                Invoices
              </button>
              <button
                onClick={() => setDataView('sales_orders')}
                className={`px-3 md:px-4 py-2 rounded-lg font-medium transition-colors text-sm whitespace-nowrap ${
                  dataView === 'sales_orders'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
              >
                Sales Orders
              </button>
              <button
                onClick={() => setDataView('installs')}
                className={`px-3 md:px-4 py-2 rounded-lg font-medium transition-colors text-sm whitespace-nowrap ${
                  dataView === 'installs'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
              >
                Installs
              </button>
            </div>

            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`flex items-center gap-2 px-3 md:px-4 py-2 rounded-lg font-medium transition-colors text-sm ${
                showFilters
                  ? 'bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300'
                  : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600'
              }`}
            >
              <Filter className="w-4 h-4" />
              Filters
            </button>
          </div>

          {showFilters && (
            <div className="mt-4 p-3 md:p-4 bg-gray-50 dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-200">Data Source</label>
                  <select
                    value={filters.dataSource}
                    onChange={(e) => setFilters({ ...filters, dataSource: e.target.value as 'quickbooks' | 'csv' | 'both' })}
                    className="w-full px-3 py-2 border dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-800 dark:text-white"
                  >
                    <option value="both">All Sources</option>
                    <option value="csv">CSV Only</option>
                    <option value="quickbooks">QuickBooks Only</option>
                  </select>
                </div>

                {dataView !== 'customers' && (
                  <>
                    <div>
                      <label className="block text-sm font-medium mb-1 dark:text-gray-200">From Date</label>
                      <input
                        type="date"
                        value={filters.dateFrom}
                        onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value })}
                        className="w-full px-3 py-2 border dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-800 dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-1 dark:text-gray-200">To Date</label>
                      <input
                        type="date"
                        value={filters.dateTo}
                        onChange={(e) => setFilters({ ...filters, dateTo: e.target.value })}
                        className="w-full px-3 py-2 border dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-800 dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-1 dark:text-gray-200">Status</label>
                      <select
                        value={filters.status}
                        onChange={(e) => setFilters({ ...filters, status: e.target.value })}
                        className="w-full px-3 py-2 border dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-800 dark:text-white"
                      >
                        <option value="">All Statuses</option>
                        {dataView === 'invoices' && (
                          <>
                            <option value="Pending">Pending</option>
                            <option value="Paid">Paid</option>
                            <option value="Overdue">Overdue</option>
                          </>
                        )}
                        {dataView === 'sales_orders' && (
                          <>
                            <option value="Pending">Pending</option>
                            <option value="Shipped">Shipped</option>
                            <option value="Delivered">Delivered</option>
                          </>
                        )}
                        {dataView === 'installs' && (
                          <>
                            <option value="Scheduled">Scheduled</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Completed">Completed</option>
                            <option value="Cancelled">Cancelled</option>
                          </>
                        )}
                      </select>
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-200">Postcode Area</label>
                  <input
                    type="text"
                    placeholder="e.g., SW1"
                    value={filters.postcodeArea}
                    onChange={(e) => setFilters({ ...filters, postcodeArea: e.target.value })}
                    className="w-full px-3 py-2 border dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-200">Search</label>
                  <input
                    type="text"
                    placeholder="Search by name..."
                    value={filters.searchQuery}
                    onChange={(e) => setFilters({ ...filters, searchQuery: e.target.value })}
                    className="w-full px-3 py-2 border dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-800 dark:text-white"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden relative">
        <div className="flex-1 p-3 md:p-6">
          {isLoading ? (
            <div className="h-full flex items-center justify-center bg-white dark:bg-gray-800 rounded-lg shadow">
              <div className="text-center">
                <RefreshCw className="w-12 h-12 mx-auto mb-4 animate-spin text-blue-600 dark:text-blue-400" />
                <p className="text-gray-600 dark:text-gray-400">Loading map data...</p>
              </div>
            </div>
          ) : locations.length === 0 ? (
            <div className="h-full flex items-center justify-center bg-white dark:bg-gray-800 rounded-lg shadow">
              <div className="text-center p-4 md:p-8">
                <MapPin className="w-12 h-12 md:w-16 md:h-16 mx-auto mb-4 text-gray-400 dark:text-gray-600" />
                <h3 className="text-lg md:text-xl font-semibold mb-2 dark:text-white">No data to display</h3>
                <p className="text-sm md:text-base text-gray-600 dark:text-gray-400 mb-4">
                  Import a CSV file or connect QuickBooks to get started
                </p>
                <button
                  onClick={() => setShowCSVImport(true)}
                  className="px-4 md:px-6 py-2 md:py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm md:text-base"
                >
                  Import CSV Data
                </button>
              </div>
            </div>
          ) : (
            <div className="relative h-full">
              <MapView
                locations={locations}
                pois={pois}
                onMapMove={setCurrentMapBounds}
                onSearchPOIs={fetchPOIs}
                poiSettings={poiSettings}
                isFetchingPOIs={isFetchingPOIs}
              />
              {showPOIList && pois.length > 0 && (
                <POIList pois={pois} onClose={() => setShowPOIList(false)} />
              )}
              <button
                onClick={() => setShowSidebar(true)}
                className="md:hidden fixed bottom-6 right-6 z-40 p-3 bg-blue-600 text-white rounded-full shadow-lg hover:bg-blue-700 transition-colors"
                title="Show statistics"
              >
                <MapPin className="w-6 h-6" />
              </button>
            </div>
          )}
        </div>

        {showSidebar && (
          <div
            className="md:hidden fixed inset-0 bg-black bg-opacity-50 z-40"
            onClick={() => setShowSidebar(false)}
          />
        )}

        <div className={`${
          showSidebar ? 'translate-x-0' : 'translate-x-full'
        } md:translate-x-0 fixed md:relative right-0 top-0 h-full w-80 bg-white dark:bg-gray-800 border-l dark:border-gray-700 p-4 md:p-6 overflow-y-auto transition-transform duration-300 ease-in-out z-50 shadow-lg md:shadow-none`}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold dark:text-white">Statistics</h2>
            <button
              onClick={() => setShowSidebar(false)}
              className="md:hidden p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors dark:text-gray-200"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-4">
            <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
              <div className="text-sm text-blue-700 dark:text-blue-400 mb-1">Total Records</div>
              <div className="text-2xl font-bold text-blue-900 dark:text-blue-300">{stats.totalRecords}</div>
            </div>

            {dataView !== 'customers' && (
              <div className="p-4 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800">
                <div className="text-sm text-green-700 dark:text-green-400 mb-1">Total Amount</div>
                <div className="text-2xl font-bold text-green-900 dark:text-green-300">
                  £{stats.totalAmount.toFixed(2)}
                </div>
              </div>
            )}

            <div className="p-4 bg-gray-50 dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700">
              <div className="text-sm text-gray-700 dark:text-gray-400 mb-1">CSV Records</div>
              <div className="text-2xl font-bold text-gray-900 dark:text-gray-200">{stats.csvCount}</div>
            </div>

            <div className="p-4 bg-gray-50 dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700">
              <div className="text-sm text-gray-700 dark:text-gray-400 mb-1">QuickBooks Records</div>
              <div className="text-2xl font-bold text-gray-900 dark:text-gray-200">{stats.quickbooksCount}</div>
            </div>
          </div>

          <div className="mt-6 pt-6 border-t dark:border-gray-700">
            <h3 className="font-semibold mb-3 dark:text-white">Legend</h3>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 bg-blue-500 rounded-full"></div>
                <span className="text-sm dark:text-gray-300">All Locations</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showCSVImport && (
        <CSVImport
          dataView={dataView}
          onClose={() => setShowCSVImport(false)}
          onSuccess={() => {
            loadData();
            loadLastSync();
          }}
        />
      )}

      {showSettings && (
        <Settings
          onClose={() => setShowSettings(false)}
          poiSettings={poiSettings}
          onPOISettingsChange={setPOISettings}
        />
      )}

      {showHelp && (
        <HelpModal onClose={() => setShowHelp(false)} />
      )}

      {showDuplicates && (
        <DuplicateManager
          onClose={() => setShowDuplicates(false)}
          onMergeComplete={() => {
            loadData();
            setShowDuplicates(false);
          }}
        />
      )}
    </div>
  );
}

export default App;
