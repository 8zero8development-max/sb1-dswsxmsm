import { createClient } from '@supabase/supabase-js';
import Papa from 'papaparse';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '../.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL!;
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY!;

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing Supabase credentials in .env file');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

const UK_POSTCODE_REGEX = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;

function extractUKPostcode(address: string): string | null {
  if (!address) return null;

  const parts = address.split(',').map(p => p.trim());
  for (const part of parts) {
    const cleaned = part.replace(/\s+/g, ' ').trim();
    if (UK_POSTCODE_REGEX.test(cleaned)) {
      return cleaned.toUpperCase();
    }
  }

  const words = address.split(/\s+/);
  for (let i = 0; i < words.length - 1; i++) {
    const potential = `${words[i]} ${words[i + 1]}`.trim();
    if (UK_POSTCODE_REGEX.test(potential)) {
      return potential.toUpperCase();
    }
  }

  return null;
}

async function geocodeUKPostcode(postcode: string): Promise<{ latitude: number; longitude: number } | null> {
  try {
    const cleanedPostcode = postcode.replace(/\s+/g, '').toUpperCase();
    const response = await fetch(
      `https://api.postcodes.io/postcodes/${encodeURIComponent(cleanedPostcode)}`
    );

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    if (data.status === 200 && data.result) {
      return {
        latitude: data.result.latitude,
        longitude: data.result.longitude
      };
    }

    return null;
  } catch (error) {
    console.error('Error geocoding postcode:', postcode, error);
    return null;
  }
}

async function clearExistingData() {
  console.log('Clearing existing customer data...');
  const { error } = await supabase.from('customers').delete().neq('id', '00000000-0000-0000-0000-000000000000');

  if (error) {
    console.error('Error clearing data:', error);
    throw error;
  }
  console.log('✓ Existing data cleared');
}

async function importCustomers(csvPath: string) {
  console.log('Reading CSV file...');
  const csvContent = fs.readFileSync(csvPath, 'utf-8');

  return new Promise<void>((resolve, reject) => {
    Papa.parse(csvContent, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          const rows = results.data as Record<string, string>[];
          console.log(`Found ${rows.length} customers to import`);

          let imported = 0;
          let geocoded = 0;
          let failed = 0;
          let skipped = 0;

          const postcodeCache = new Map<string, { latitude: number; longitude: number }>();
          const BATCH_SIZE = 100;
          const customerBatch: Record<string, unknown>[] = [];

          for (let i = 0; i < rows.length; i++) {
            const row = rows[i];

            if (!row.Name || row.Name.trim() === '') {
              skipped++;
              continue;
            }

            const addressParts = [
              row['Street Address'],
              row.City,
              row.State,
              row.Country,
              row.Zip
            ].filter(p => p && p.trim());

            const fullAddress = addressParts.join(', ');
            const postcode = row.Zip || extractUKPostcode(fullAddress);

            let latitude = null;
            let longitude = null;

            if (postcode) {
              const normalizedPostcode = postcode.replace(/\s+/g, '').toUpperCase();

              if (postcodeCache.has(normalizedPostcode)) {
                const cached = postcodeCache.get(normalizedPostcode)!;
                latitude = cached.latitude;
                longitude = cached.longitude;
                geocoded++;
              } else {
                await new Promise(resolve => setTimeout(resolve, 100));
                const geocoded_result = await geocodeUKPostcode(postcode);
                if (geocoded_result) {
                  latitude = geocoded_result.latitude;
                  longitude = geocoded_result.longitude;
                  postcodeCache.set(normalizedPostcode, { latitude, longitude });
                  geocoded++;
                }
              }
            }

            const customerData = {
              external_id: row.Name,
              name: row['Company name'] || row.Name,
              email: row.Email || null,
              phone: row.Phone || null,
              billing_address: fullAddress || null,
              shipping_address: fullAddress || null,
              postcode: postcode,
              latitude: latitude,
              longitude: longitude,
              data_source: 'csv' as const,
              metadata: {
                open_balance: row['Open balance'] || '0.00',
                attachments: row.Attachments || '0'
              }
            };

            customerBatch.push(customerData);

            if (customerBatch.length >= BATCH_SIZE || i === rows.length - 1) {
              const { data, error } = await supabase
                .from('customers')
                .insert(customerBatch)
                .select('id');

              if (error) {
                console.error(`Batch insert failed:`, error);
                failed += customerBatch.length;
              } else {
                imported += data?.length || customerBatch.length;
              }

              customerBatch.length = 0;
            }

            if ((i + 1) % 100 === 0) {
              console.log(`Progress: ${i + 1}/${rows.length} customers processed (${imported} imported, ${geocoded} geocoded)...`);
            }
          }

          await supabase.from('sync_logs').insert({
            sync_type: 'csv_upload',
            status: 'success',
            records_synced: imported,
            completed_at: new Date().toISOString(),
            metadata: {
              total_rows: rows.length,
              imported: imported,
              geocoded: geocoded,
              failed: failed,
              skipped: skipped
            }
          });

          console.log('\n=== Import Summary ===');
          console.log(`Total customers: ${rows.length}`);
          console.log(`Successfully imported: ${imported}`);
          console.log(`Geocoded (with caching): ${geocoded}`);
          console.log(`Failed: ${failed}`);
          console.log(`Skipped (empty): ${skipped}`);
          console.log('=====================\n');

          resolve();
        } catch (error) {
          reject(error);
        }
      },
      error: (error) => {
        reject(error);
      }
    });
  });
}

async function main() {
  try {
    const csvPath = process.argv[2] || path.join(__dirname, '../public/sample-customers.csv');

    if (!fs.existsSync(csvPath)) {
      console.error(`CSV file not found: ${csvPath}`);
      console.log('Usage: npm run import-customers [path-to-csv]');
      process.exit(1);
    }

    console.log('Starting customer import...\n');

    await clearExistingData();
    await importCustomers(csvPath);

    console.log('✓ Import completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('Import failed:', error);
    process.exit(1);
  }
}

main();
