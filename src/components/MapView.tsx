import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet.markercluster';
import { MapLocation, POI } from '../types';
import { Layers, Search } from 'lucide-react';

interface MapViewProps {
  locations: MapLocation[];
  pois: POI[];
  onMapMove?: (bounds: { south: number; west: number; north: number; east: number }) => void;
  onSearchPOIs?: () => void;
  poiSettings?: { enabled: boolean };
  isFetchingPOIs?: boolean;
}

export function MapView({ locations, pois, onMapMove, onSearchPOIs, poiSettings, isFetchingPOIs }: MapViewProps) {
  const mapRef = useRef<L.Map | null>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);
  const poiMarkersRef = useRef<L.LayerGroup | null>(null);
  const clusterGroupRef = useRef<L.MarkerClusterGroup | null>(null);
  const [clusteringEnabled, setClusteringEnabled] = useState(() => {
    const saved = localStorage.getItem('mapClusteringEnabled');
    return saved ? JSON.parse(saved) : false;
  });

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current).setView([54.5, -4], 6);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    markersRef.current = L.layerGroup().addTo(map);
    poiMarkersRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const handleMapMove = () => {
      if (onMapMove && mapRef.current) {
        const bounds = mapRef.current.getBounds();
        onMapMove({
          south: bounds.getSouth(),
          west: bounds.getWest(),
          north: bounds.getNorth(),
          east: bounds.getEast()
        });
      }
    };

    map.on('moveend', handleMapMove);

    return () => {
      if (mapRef.current) {
        mapRef.current.off('moveend', handleMapMove);
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [onMapMove]);

  useEffect(() => {
    localStorage.setItem('mapClusteringEnabled', JSON.stringify(clusteringEnabled));
  }, [clusteringEnabled]);

  useEffect(() => {
    if (!mapRef.current || !markersRef.current) return;

    if (clusterGroupRef.current) {
      mapRef.current.removeLayer(clusterGroupRef.current);
      clusterGroupRef.current = null;
    }
    markersRef.current.clearLayers();

    const validLocations = locations.filter(
      loc => loc.latitude && loc.longitude
    );

    if (validLocations.length === 0) return;

    const getMarkerIcon = (location: MapLocation) => {
      return L.icon({
        iconUrl: '/5c200626-2df2-41c3-9cd7-afc11d15b1c5.png',
        iconSize: [40, 50],
        iconAnchor: [20, 50],
        popupAnchor: [0, -50]
      });
    };

    const createMarkers = () => {
      const markers: L.Marker[] = [];

      validLocations.forEach(location => {
        const marker = L.marker([location.latitude, location.longitude], {
          icon: getMarkerIcon(location)
        });

        let popupContent = `
          <div class="p-2">
            <h3 class="font-semibold text-sm mb-2">${location.name}</h3>
            <p class="text-xs text-gray-600 mb-1">
              <span class="font-medium">Type:</span> ${location.type.replace('_', ' ')}
            </p>
            <p class="text-xs text-gray-600 mb-1">
              <span class="font-medium">Source:</span> ${location.data_source}
            </p>
        `;

        if (location.email) {
          popupContent += `<p class="text-xs text-gray-600 mb-1"><span class="font-medium">Email:</span> ${location.email}</p>`;
        }

        if (location.phone) {
          popupContent += `<p class="text-xs text-gray-600 mb-1"><span class="font-medium">Phone:</span> ${location.phone}</p>`;
        }

        if (location.address) {
          popupContent += `<p class="text-xs text-gray-600 mb-1"><span class="font-medium">Address:</span> ${location.address}</p>`;
        }

        if (location.postcode) {
          popupContent += `<p class="text-xs text-gray-600 mb-1"><span class="font-medium">Postcode:</span> ${location.postcode}</p>`;
        }

        if (location.amount) {
          popupContent += `<p class="text-xs text-gray-600 mb-1"><span class="font-medium">Amount:</span> £${location.amount.toFixed(2)}</p>`;
        }

        if (location.status) {
          popupContent += `<p class="text-xs text-gray-600 mb-1"><span class="font-medium">Status:</span> ${location.status}</p>`;
        }

        if (location.date) {
          popupContent += `<p class="text-xs text-gray-600"><span class="font-medium">Date:</span> ${new Date(location.date).toLocaleDateString()}</p>`;
        }

        popupContent += `</div>`;

        marker.bindPopup(popupContent);
        markers.push(marker);
      });

      return markers;
    };

    const markers = createMarkers();

    if (clusteringEnabled) {
      clusterGroupRef.current = L.markerClusterGroup({
        chunkedLoading: true,
        maxClusterRadius: 80,
        spiderfyOnMaxZoom: true,
        showCoverageOnHover: false,
        zoomToBoundsOnClick: true,
      });

      markers.forEach(marker => clusterGroupRef.current!.addLayer(marker));
      mapRef.current.addLayer(clusterGroupRef.current);
    } else {
      markers.forEach(marker => markersRef.current!.addLayer(marker));
    }

    if (validLocations.length > 0) {
      const bounds = L.latLngBounds(
        validLocations.map(loc => [loc.latitude, loc.longitude])
      );
      mapRef.current.fitBounds(bounds, { padding: [50, 50] });
    }
  }, [locations, clusteringEnabled]);

  useEffect(() => {
    if (!mapRef.current || !poiMarkersRef.current) return;

    poiMarkersRef.current.clearLayers();

    if (pois.length === 0) return;

    const getPOIMarkerIcon = (type: string) => {
      const color = type.includes('pub') || type.includes('bar') || type.includes('nightclub')
        ? '#f59e0b'
        : type.includes('restaurant')
        ? '#ef4444'
        : type.includes('shop') || type.includes('convenience') || type.includes('supermarket')
        ? '#10b981'
        : type.includes('hotel')
        ? '#8b5cf6'
        : '#6b7280';

      const svg = `
        <svg width="30" height="40" viewBox="0 0 30 40" xmlns="http://www.w3.org/2000/svg">
          <path d="M15 0C6.716 0 0 6.716 0 15c0 8.284 15 25 15 25s15-16.716 15-25C30 6.716 23.284 0 15 0z" fill="${color}" opacity="0.8"/>
          <circle cx="15" cy="15" r="6" fill="white"/>
        </svg>
      `;

      return L.icon({
        iconUrl: 'data:image/svg+xml;base64,' + btoa(svg),
        iconSize: [30, 40],
        iconAnchor: [15, 40],
        popupAnchor: [0, -40]
      });
    };

    pois.forEach(poi => {
      const marker = L.marker([poi.latitude, poi.longitude], {
        icon: getPOIMarkerIcon(poi.type)
      });

      const typeLabel = poi.type.split('=')[1]?.replace('_', ' ') || 'Business';

      let popupContent = `
        <div class="p-2">
          <h3 class="font-semibold text-sm mb-2">${poi.name}</h3>
          <p class="text-xs text-gray-600 mb-1">
            <span class="font-medium">Type:</span> ${typeLabel}
          </p>
          <p class="text-xs text-orange-600 mb-1">
            <span class="font-medium">Potential Customer</span>
          </p>
      `;

      if (poi.address) {
        popupContent += `<p class="text-xs text-gray-600 mb-1"><span class="font-medium">Address:</span> ${poi.address}</p>`;
      }

      if (poi.phone) {
        popupContent += `<p class="text-xs text-gray-600 mb-1"><span class="font-medium">Phone:</span> ${poi.phone}</p>`;
      }

      if (poi.website) {
        popupContent += `<p class="text-xs text-gray-600 mb-1"><span class="font-medium">Website:</span> <a href="${poi.website}" target="_blank" class="text-blue-600 hover:underline">${poi.website}</a></p>`;
      }

      popupContent += `</div>`;

      marker.bindPopup(popupContent);
      poiMarkersRef.current!.addLayer(marker);
    });
  }, [pois]);

  return (
    <div className="relative w-full h-full">
      <div ref={mapContainerRef} className="w-full h-full rounded-lg overflow-hidden shadow-lg" />

      <div className="absolute top-4 right-4 z-[1000] flex flex-col gap-2">
        <button
          onClick={() => setClusteringEnabled(!clusteringEnabled)}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg shadow-lg transition-all ${
            clusteringEnabled
              ? 'bg-blue-600 text-white hover:bg-blue-700'
              : 'bg-white text-gray-700 hover:bg-gray-50'
          }`}
          title={clusteringEnabled ? 'Disable marker clustering' : 'Enable marker clustering'}
        >
          <Layers size={18} />
          <span className="text-sm font-medium">
            {clusteringEnabled ? 'Clustering On' : 'Clustering Off'}
          </span>
        </button>

        {poiSettings?.enabled && (
          <button
            onClick={onSearchPOIs}
            disabled={isFetchingPOIs}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg shadow-lg transition-all ${
              isFetchingPOIs
                ? 'bg-gray-400 text-white cursor-not-allowed'
                : 'bg-green-600 text-white hover:bg-green-700'
            }`}
            title="Search for POIs in current view"
          >
            <Search size={18} />
            <span className="text-sm font-medium">
              {isFetchingPOIs ? 'Searching...' : 'Search POIs'}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
