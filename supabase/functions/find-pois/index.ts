import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface POIRequest {
  bounds: {
    south: number;
    west: number;
    north: number;
    east: number;
  };
  types: string[];
}

interface POIResult {
  id: string;
  name: string;
  type: string;
  latitude: number;
  longitude: number;
  address?: string;
  phone?: string;
  website?: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 200,
      headers: corsHeaders,
    });
  }

  try {
    console.log('POI request received');
    const { bounds, types }: POIRequest = await req.json();
    console.log('Bounds:', bounds);
    console.log('Types:', types);

    const latRange = bounds.north - bounds.south;
    const lonRange = bounds.east - bounds.west;
    const area = latRange * lonRange;

    if (area > 0.04) {
      return new Response(
        JSON.stringify({
          error: 'Search area too large. Please zoom in or reduce the search radius.',
          pois: [],
          count: 0
        }),
        {
          status: 400,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
          },
        }
      );
    }

    const typeQueries = types.map(type => {
      const [key, value] = type.split('=');
      return `node["${key}"="${value}"](${bounds.south},${bounds.west},${bounds.north},${bounds.east});`;
    }).join('\n');

    const overpassQuery = `
      [out:json][timeout:15][maxsize:536870912];
      (
        ${typeQueries}
      );
      out body 100;
    `;

    console.log('Overpass query:', overpassQuery);

    const overpassUrl = 'https://overpass-api.de/api/interpreter';
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);

    try {
      const response = await fetch(overpassUrl, {
        method: 'POST',
        body: `data=${encodeURIComponent(overpassQuery)}`,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`Overpass API error: ${response.status}`);
      }

      const data = await response.json();

      interface OSMElement {
        type: string;
        id: number;
        lat: number;
        lon: number;
        tags: Record<string, string>;
      }

      const pois: POIResult[] = data.elements
        .filter((element: OSMElement) => element.type === 'node' && element.tags?.name)
        .map((element: OSMElement) => {
          const typeTag = types.find(type => {
            const [key, value] = type.split('=');
            return element.tags[key] === value;
          }) || 'unknown';

          return {
            id: `osm-${element.id}`,
            name: element.tags.name,
            type: typeTag,
            latitude: element.lat,
            longitude: element.lon,
            address: element.tags['addr:street']
              ? `${element.tags['addr:housenumber'] || ''} ${element.tags['addr:street']}`.trim()
              : undefined,
            phone: element.tags.phone,
            website: element.tags.website,
          };
        })
        .slice(0, 100);

      console.log(`Found ${pois.length} POIs`);

      return new Response(
        JSON.stringify({ pois, count: pois.length }),
        {
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
          },
        }
      );
    } catch (fetchError) {
      clearTimeout(timeoutId);
      if (fetchError.name === 'AbortError') {
        throw new Error('Request timeout - search area may be too large or API is busy');
      }
      throw fetchError;
    }
  } catch (error) {
    console.error('Error fetching POIs:', error);
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : 'Unknown error',
        pois: [],
        count: 0
      }),
      {
        status: 500,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json',
        },
      }
    );
  }
});
