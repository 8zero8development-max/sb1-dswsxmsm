import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 200,
      headers: corsHeaders,
    });
  }

  try {
    const url = new URL(req.url);
    const code = url.searchParams.get('code');
    const realmId = url.searchParams.get('realmId');
    const userId = url.searchParams.get('state');

    console.log('OAuth callback received:', { code: code?.substring(0, 10) + '...', realmId, userId });

    if (!code || !realmId || !userId) {
      console.error('Missing code, realmId, or userId');
      return new Response(
        JSON.stringify({ error: 'Missing authorization code, realm ID, or user ID' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const clientId = Deno.env.get('QUICKBOOKS_CLIENT_ID');
    const clientSecret = Deno.env.get('QUICKBOOKS_CLIENT_SECRET');
    const redirectUri = Deno.env.get('QUICKBOOKS_REDIRECT_URI');

    console.log('Environment check:', { 
      hasClientId: !!clientId, 
      hasClientSecret: !!clientSecret, 
      redirectUri 
    });

    if (!clientId || !clientSecret || !redirectUri) {
      console.error('Missing QuickBooks credentials');
      throw new Error('QuickBooks credentials not configured');
    }

    const authString = btoa(`${clientId}:${clientSecret}`);

    console.log('Exchanging code for tokens...');
    const tokenResponse = await fetch('https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer', {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': `Basic ${authString}`,
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: code,
        redirect_uri: redirectUri,
      }),
    });

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text();
      console.error('Token exchange failed:', errorText);
      throw new Error(`Token exchange failed: ${errorText}`);
    }

    const tokens = await tokenResponse.json();
    console.log('Tokens received successfully');

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const expiresAt = new Date();
    expiresAt.setSeconds(expiresAt.getSeconds() + tokens.expires_in);

    const { data: existing } = await supabase
      .from('quickbooks_connections')
      .select('id')
      .eq('user_id', userId)
      .eq('realm_id', realmId)
      .maybeSingle();

    const connectionData = {
      user_id: userId,
      realm_id: realmId,
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      token_expires_at: expiresAt.toISOString(),
      is_active: true,
      updated_at: new Date().toISOString(),
    };

    if (existing) {
      console.log('Updating existing connection');
      await supabase
        .from('quickbooks_connections')
        .update(connectionData)
        .eq('id', existing.id);
    } else {
      console.log('Creating new connection');
      await supabase
        .from('quickbooks_connections')
        .insert({ ...connectionData, created_at: new Date().toISOString() });
    }

    const appUrl = Deno.env.get('APP_URL') || 'http://localhost:5173';
    const redirectUrl = `${appUrl}?qb_connected=true`;

    console.log('Redirecting to app:', redirectUrl);

    return new Response(null, {
      status: 302,
      headers: {
        ...corsHeaders,
        'Location': redirectUrl,
      },
    });

  } catch (error) {
    console.error('OAuth callback error:', error);
    
    const errorHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>QuickBooks Connection Error</title>
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
              display: flex;
              align-items: center;
              justify-content: center;
              min-height: 100vh;
              margin: 0;
              background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            }
            .container {
              background: white;
              padding: 2rem;
              border-radius: 8px;
              box-shadow: 0 4px 6px rgba(0,0,0,0.1);
              max-width: 500px;
              text-align: center;
            }
            h1 {
              color: #dc2626;
              margin: 0 0 1rem 0;
            }
            p {
              color: #374151;
              line-height: 1.6;
              margin: 1rem 0;
            }
            .error-details {
              background: #fee2e2;
              border: 1px solid #fecaca;
              border-radius: 4px;
              padding: 1rem;
              margin: 1rem 0;
              color: #991b1b;
              font-size: 0.875rem;
              text-align: left;
            }
            .instructions {
              background: #eff6ff;
              border: 1px solid #dbeafe;
              border-radius: 4px;
              padding: 1rem;
              margin: 1rem 0;
              text-align: left;
            }
            .instructions ol {
              margin: 0.5rem 0;
              padding-left: 1.5rem;
            }
            .instructions li {
              margin: 0.5rem 0;
              color: #1e40af;
            }
            button {
              background: #2563eb;
              color: white;
              border: none;
              padding: 0.75rem 1.5rem;
              border-radius: 4px;
              cursor: pointer;
              font-size: 1rem;
              margin-top: 1rem;
            }
            button:hover {
              background: #1d4ed8;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <h1>QuickBooks Connection Failed</h1>
            <p>There was an error connecting to QuickBooks. This usually means the environment variables are not configured.</p>
            
            <div class="error-details">
              <strong>Error:</strong> ${error.message}
            </div>
            
            <div class="instructions">
              <strong>Required Configuration:</strong>
              <ol>
                <li>Go to your Supabase dashboard</li>
                <li>Navigate to: Edge Functions → Manage secrets</li>
                <li>Add these secrets:
                  <ul>
                    <li><code>QUICKBOOKS_CLIENT_ID</code></li>
                    <li><code>QUICKBOOKS_CLIENT_SECRET</code></li>
                    <li><code>QUICKBOOKS_REDIRECT_URI</code></li>
                    <li><code>APP_URL</code></li>
                  </ul>
                </li>
                <li>Redeploy your edge functions</li>
              </ol>
            </div>
            
            <button onclick="window.close()">Close Window</button>
          </div>
        </body>
      </html>
    `;
    
    return new Response(errorHtml, {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'text/html' },
    });
  }
});
