import { useEffect, useState } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export type LocationPoint = { latitude: number; longitude: number };

const pinIcon = L.divIcon({
  className: '',
  html: '<div style="width:28px;height:28px;background:#087e75;border:2px solid white;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 2px 5px #0005;display:grid;place-items:center"><span style="width:10px;height:10px;border-radius:50%;background:white"></span></div>',
  iconSize: [28, 28],
  iconAnchor: [14, 28],
});

function MapInteraction({ editing, onChange }: { editing: boolean; onChange: (point: LocationPoint) => void }) {
  const map = useMap();
  useEffect(() => {
    if (editing) { map.dragging.enable(); map.touchZoom.enable(); }
    else { map.dragging.disable(); map.touchZoom.disable(); }
  }, [editing, map]);
  useMapEvents({
    click(event) {
      if (editing) onChange({ latitude: event.latlng.lat, longitude: event.latlng.lng });
    },
  });
  return null;
}

export default function OwnerLocationMap({ point, editing, onChange }: {
  point: LocationPoint | null;
  editing: boolean;
  onChange: (point: LocationPoint) => void;
}) {
  const [center] = useState<[number, number]>(() => point
    ? [point.latitude, point.longitude] : [37.9838, 23.7275]);
  return (
    <MapContainer center={center} zoom={point ? 16 : 12} scrollWheelZoom={false}
      className={`isolate w-full rounded-xl border border-teal-100 sm:h-52 ${editing ? 'h-48' : 'h-32'}`}>
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <MapInteraction editing={editing} onChange={onChange} />
      {point && <Marker position={[point.latitude, point.longitude]} icon={pinIcon} draggable={editing}
        eventHandlers={{ dragend(event) {
          const position = (event.target as L.Marker).getLatLng();
          onChange({ latitude: position.lat, longitude: position.lng });
        } }} />}
    </MapContainer>
  );
}
