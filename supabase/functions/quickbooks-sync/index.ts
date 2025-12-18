import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

interface QuickBooksCustomer {
  Id: string;
  DisplayName: string;
  BillAddr?: {
    Line1?: string;
    City?: string;
    PostalCode?: string;
  };
}

interface QuickBooksInvoice {
  Id: string;
  DocNumber: string;
  TxnDate: string;
  TotalAmt: number;
  Balance: number;
  CustomerRef: {
    value: string;
    name: string;
  };
  BillAddr?: {
    Line1?: string;
    City?: string;
    PostalCode?: string;
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 200,
      headers: corsHeaders,
    });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { data: connection } = await supabase
      .from('quickbooks_connections')
      .select('*')
      .eq('user_id', 'default')
      .eq('is_active', true)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!connection) {
      return new Response(
        JSON.stringify({ error: 'No active QuickBooks connection found' }),
        {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    let accessToken = connection.access_token;
    const tokenExpiry = new Date(connection.token_expires_at);
    const now = new Date();

    if (now >= tokenExpiry) {
      const clientId = Deno.env.get('QUICKBOOKS_CLIENT_ID');
      const clientSecret = Deno.env.get('QUICKBOOKS_CLIENT_SECRET');
      const authString = btoa(`${clientId}:${clientSecret}`);

      const refreshResponse = await fetch('https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer', {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
          'Authorization': `Basic ${authString}`,
        },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: connection.refresh_token,
        }),
      });

      if (!refreshResponse.ok) {
        throw new Error('Failed to refresh token');
      }

      const tokens = await refreshResponse.json();
      accessToken = tokens.access_token;

      const newExpiry = new Date();
      newExpiry.setSeconds(newExpiry.getSeconds() + tokens.expires_in);

      await supabase
        .from('quickbooks_connections')
        .update({
          access_token: tokens.access_token,
          refresh_token: tokens.refresh_token,
          token_expires_at: newExpiry.toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', connection.id);
    }

    const baseUrl = `https://quickbooks.api.intuit.com/v3/company/${connection.realm_id}`;
    const headers = {
      'Authorization': `Bearer ${accessToken}`,
      'Accept': 'application/json',
    };

    const [customersRes, invoicesRes] = await Promise.all([
      fetch(`${baseUrl}/query?query=SELECT * FROM Customer`, { headers }),
      fetch(`${baseUrl}/query?query=SELECT * FROM Invoice`, { headers }),
    ]);

    if (!customersRes.ok || !invoicesRes.ok) {
      throw new Error('Failed to fetch QuickBooks data');
    }

    const customersData = await customersRes.json();
    const invoicesData = await invoicesRes.json();

    const customers = customersData.QueryResponse?.Customer || [];
    const invoices = invoicesData.QueryResponse?.Invoice || [];

    const { data: geocodeFunction } = await supabase.functions.invoke('geocode-address');

    for (const customer of customers as QuickBooksCustomer[]) {
      const postcode = customer.BillAddr?.PostalCode;
      if (!postcode) continue;

      const address = [
        customer.BillAddr?.Line1,
        customer.BillAddr?.City,
        postcode,
        'UK'
      ].filter(Boolean).join(', ');

      let latitude = null;
      let longitude = null;

      try {
        const geocodeRes = await fetch(`${supabaseUrl}/functions/v1/geocode-address`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${supabaseKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ address }),
        });

        if (geocodeRes.ok) {
          const geocode = await geocodeRes.json();
          latitude = geocode.latitude;
          longitude = geocode.longitude;
        }
      } catch (e) {
        console.error('Geocoding failed:', e);
      }

      const { data: existing } = await supabase
        .from('customers')
        .select('id')
        .eq('quickbooks_id', customer.Id)
        .maybeSingle();

      const customerData = {
        quickbooks_id: customer.Id,
        name: customer.DisplayName,
        billing_address: address,
        postcode: postcode,
        latitude: latitude,
        longitude: longitude,
        data_source: 'quickbooks',
        metadata: { original: customer },
        updated_at: new Date().toISOString(),
      };

      if (existing) {
        await supabase
          .from('customers')
          .update(customerData)
          .eq('id', existing.id);
      } else {
        await supabase
          .from('customers')
          .insert({ ...customerData, created_at: new Date().toISOString() });
      }
    }

    for (const invoice of invoices as QuickBooksInvoice[]) {
      const postcode = invoice.BillAddr?.PostalCode;
      if (!postcode) continue;

      const address = [
        invoice.BillAddr?.Line1,
        invoice.BillAddr?.City,
        postcode,
        'UK'
      ].filter(Boolean).join(', ');

      let latitude = null;
      let longitude = null;

      try {
        const geocodeRes = await fetch(`${supabaseUrl}/functions/v1/geocode-address`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${supabaseKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ address }),
        });

        if (geocodeRes.ok) {
          const geocode = await geocodeRes.json();
          latitude = geocode.latitude;
          longitude = geocode.longitude;
        }
      } catch (e) {
        console.error('Geocoding failed:', e);
      }

      const { data: existing } = await supabase
        .from('invoices')
        .select('id')
        .eq('quickbooks_id', invoice.Id)
        .maybeSingle();

      const status = invoice.Balance === 0 ? 'Paid' : invoice.Balance < invoice.TotalAmt ? 'Partial' : 'Pending';

      const invoiceData = {
        quickbooks_id: invoice.Id,
        invoice_number: invoice.DocNumber,
        invoice_date: invoice.TxnDate,
        total_amount: invoice.TotalAmt,
        billing_address: address,
        postcode: postcode,
        latitude: latitude,
        longitude: longitude,
        status: status,
        data_source: 'quickbooks',
        metadata: {
          customer_name: invoice.CustomerRef.name,
          customer_id: invoice.CustomerRef.value,
          original: invoice,
        },
        updated_at: new Date().toISOString(),
      };

      if (existing) {
        await supabase
          .from('invoices')
          .update(invoiceData)
          .eq('id', existing.id);
      } else {
        await supabase
          .from('invoices')
          .insert({ ...invoiceData, created_at: new Date().toISOString() });
      }
    }

    await supabase
      .from('sync_logs')
      .insert({
        data_source: 'quickbooks',
        status: 'success',
        records_synced: customers.length + invoices.length,
        completed_at: new Date().toISOString(),
      });

    return new Response(
      JSON.stringify({
        success: true,
        customers: customers.length,
        invoices: invoices.length,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );

  } catch (error) {
    console.error('Sync error:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});