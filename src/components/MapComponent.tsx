import React from 'react';

interface MapComponentProps {
  location: { lat: number; lng: number };
}

const MapComponent: React.FC<MapComponentProps> = ({ location }) => {
  const mapUrl = `https://www.androidauthority.com/wp-content/uploads/2022/02/rotate-a-google-map-on-pc-or-mac-1.jpg`;

  return (
    <div style={{ textAlign: 'center', marginTop: '20px' }}>
      <img
        src={mapUrl}
        alt={`Map of Latitude: ${location.lat}, Longitude: ${location.lng}`}
        style={{
          height: '400px',
          width: '600px',
          border: '1px solid #ccc',
          borderRadius: '8px',
        }}
      />
    </div>
  );
};

export default MapComponent;
