export interface UserProfile {
  name: string;
  birthMonth: number;
  birthDay: number;
}

export interface ContactProfile {
  name: string;
  status: string;
  avatar: string;
  birthMonth: number;
  birthDay: number;
  birthDateShared: boolean;
}

export interface PhotoAsset {
  id: string;
  src: string;
  alt: string;
  createdAt: string;
  duration?: string;
  labels: string[];
  limitedVisible: boolean;
  indexedVision: boolean;
}

export interface PhotoManifest {
  simulatedNow: string;
  userProfile: UserProfile;
  contact: ContactProfile;
  note: string;
  photos: PhotoAsset[];
}

export interface ChatMessage {
  id: string;
  sender: 'incoming' | 'outgoing';
  text?: string;
  photos?: PhotoAsset[];
  caption?: string;
  time: string;
  dateGroup?: string;
  tail?: boolean;
  read?: boolean;
}
