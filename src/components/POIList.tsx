import { POI } from '../types';
import { MapPin, Phone, Globe, X } from 'lucide-react';

interface POIListProps {
  pois: POI[];
  onClose: () => void;
}

export function POIList({ pois, onClose }: POIListProps) {
  const getPoiTypeLabel = (type: string) => {
    const typeMap: { [key: string]: string } = {
      'amenity=pub': 'Pub',
      'amenity=restaurant': 'Restaurant',
      'amenity=cafe': 'Cafe',
      'shop=convenience': 'Convenience Store',
      'shop=supermarket': 'Supermarket',
      'amenity=bar': 'Bar',
      'amenity=fast_food': 'Fast Food'
    };
    return typeMap[type] || type;
  };

  return (
    <div className="absolute top-4 left-4 z-[1000] w-80 max-h-[calc(100vh-8rem)] bg-white rounded-lg shadow-xl overflow-hidden flex flex-col">
      <div className="flex items-center justify-between p-4 border-b border-gray-200 bg-gray-50">
        <h3 className="text-lg font-semibold text-gray-900">
          POI Results ({pois.length})
        </h3>
        <button
          onClick={onClose}
          className="p-1 hover:bg-gray-200 rounded transition-colors"
          title="Close"
        >
          <X size={20} />
        </button>
      </div>

      <div className="overflow-y-auto flex-1">
        {pois.length === 0 ? (
          <div className="p-4 text-center text-gray-500">
            No POIs found in this area
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {pois.map((poi) => (
              <div key={poi.id} className="p-4 hover:bg-gray-50 transition-colors">
                <div className="flex items-start gap-2">
                  <MapPin size={16} className="text-blue-600 mt-1 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <h4 className="font-medium text-gray-900 truncate">
                      {poi.name}
                    </h4>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {getPoiTypeLabel(poi.type)}
                    </p>

                    {poi.address && (
                      <p className="text-sm text-gray-600 mt-2 line-clamp-2">
                        {poi.address}
                      </p>
                    )}

                    {poi.phone && (
                      <div className="flex items-center gap-1 mt-2">
                        <Phone size={14} className="text-gray-400 flex-shrink-0" />
                        <a
                          href={`tel:${poi.phone}`}
                          className="text-sm text-blue-600 hover:underline truncate"
                        >
                          {poi.phone}
                        </a>
                      </div>
                    )}

                    {poi.website && (
                      <div className="flex items-center gap-1 mt-1">
                        <Globe size={14} className="text-gray-400 flex-shrink-0" />
                        <a
                          href={poi.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-blue-600 hover:underline truncate"
                        >
                          {poi.website.replace(/^https?:\/\//, '')}
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
