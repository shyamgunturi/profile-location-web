import React from "react";

interface Profile {
  id: number;
  name: string;
  photo: string;
  description: string;
  location: { lat: number; lng: number };
}

interface ProfileCardProps {
  profile: Profile;
  onSummaryClick: (location: { lat: number; lng: number }) => void;
}

const ProfileCard: React.FC<ProfileCardProps> = ({ profile, onSummaryClick }) => {
  return (
    <div className="profile-card">
      <img src={profile.photo} alt={profile.name} />
      <h3>{profile.name}</h3>
      <p>{profile.description}</p>
      <button onClick={() => onSummaryClick(profile.location)}>Summary</button>
    </div>
  );
};

export default ProfileCard;
