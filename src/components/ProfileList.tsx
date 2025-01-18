import React from "react";
import ProfileCard from "./ProfileCard";

interface Profile {
  id: number;
  name: string;
  photo: string;
  description: string;
  location: { lat: number; lng: number };
}

interface ProfileListProps {
  profiles: Profile[];
  onSummaryClick: (location: { lat: number; lng: number }) => void;
}

const ProfileList: React.FC<ProfileListProps> = ({ profiles, onSummaryClick }) => {
  return (
    <div className="grid">
      {profiles.map((profile) => (
        <ProfileCard key={profile.id} profile={profile} onSummaryClick={onSummaryClick} />
      ))}
    </div>
  );
};

export default ProfileList;
