import React, { useState } from "react";
import ProfileList from "./components/ProfileList";
import MapComponent from "./components/MapComponent";
import { profiles } from "./data"; // Ensure `profiles` is correctly imported from data.ts

const App: React.FC = () => {
  const [selectedLocation, setSelectedLocation] = useState<{ lat: number; lng: number } | null>(null);

  const handleSummaryClick = (location: { lat: number; lng: number }) => {
    setSelectedLocation(location);
  };

  return (
    <div className="app-container">
      <header className="header">
        <h1>Profile Explorer</h1>
        <p>Click on a profile to view its location on the map!</p>
      </header>
      <main>
        <ProfileList profiles={profiles} onSummaryClick={handleSummaryClick} />
        {selectedLocation && <MapComponent location={selectedLocation} />}
      </main>
    </div>
  );
};

export default App;
