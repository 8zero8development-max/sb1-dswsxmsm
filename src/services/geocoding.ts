export interface GeocodeResult {
  latitude: number;
  longitude: number;
  formatted_address?: string;
}

const UK_POSTCODE_REGEX = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;

export function extractUKPostcode(address: string): string | null {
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

export async function geocodeUKPostcode(postcode: string): Promise<GeocodeResult | null> {
  try {
    const cleanedPostcode = postcode.replace(/\s+/g, '').toUpperCase();

    const response = await fetch(
      `https://api.postcodes.io/postcodes/${encodeURIComponent(cleanedPostcode)}`
    );

    if (!response.ok) {
      console.warn(`Failed to geocode postcode ${postcode}:`, response.statusText);
      return null;
    }

    const data = await response.json();

    if (data.status === 200 && data.result) {
      return {
        latitude: data.result.latitude,
        longitude: data.result.longitude,
        formatted_address: `${data.result.postcode}, ${data.result.admin_district}, UK`
      };
    }

    return null;
  } catch (error) {
    console.error('Error geocoding postcode:', error);
    return null;
  }
}

export async function geocodeBulkPostcodes(postcodes: string[]): Promise<Map<string, GeocodeResult>> {
  const results = new Map<string, GeocodeResult>();
  const uniquePostcodes = [...new Set(postcodes.map(p => p.replace(/\s+/g, '').toUpperCase()))];

  const batchSize = 10;
  for (let i = 0; i < uniquePostcodes.length; i += batchSize) {
    const batch = uniquePostcodes.slice(i, i + batchSize);

    await Promise.all(
      batch.map(async (postcode) => {
        const result = await geocodeUKPostcode(postcode);
        if (result) {
          results.set(postcode, result);
        }
      })
    );

    if (i + batchSize < uniquePostcodes.length) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }

  return results;
}
