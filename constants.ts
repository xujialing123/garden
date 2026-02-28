
import { MemoryItem } from './types';

// Helper to generate a random position in the garden
export const generateRandomPosition = (): [number, number, number] => {
  const SPREAD_X = 50;
  const SPREAD_Y = 25;
  const SPREAD_Z_MIN = -20;
  const SPREAD_Z_MAX = 5;

  return [
    (Math.random() - 0.5) * SPREAD_X,
    (Math.random() - 0.5) * SPREAD_Y,
    SPREAD_Z_MIN + Math.random() * (SPREAD_Z_MAX - SPREAD_Z_MIN)
  ];
};

export const generateRandomRotation = (): [number, number, number] => {
    return [
        (Math.random() - 0.5) * 0.2, 
        (Math.random() - 0.5) * 0.5, 
        (Math.random() - 0.5) * 0.1
    ];
};

// Initial tutorial memory so the garden isn't completely empty
export const INITIAL_MEMORY: MemoryItem = {
    id: 'init-1',
    title: 'Welcome to Your Garden',
    year: new Date().getFullYear().toString(),
    description: 'This is the start of your personal memory collection.',
    details: 'Upload your photos, tell your stories, and record your voice to plant new memory flowers in this space. They will remain here for you to visit anytime.',
    type: 'image',
    // Using a more reliable stable high-quality image URL from Unsplash
    imageUrls: ['https://images.unsplash.com/photo-1441974231531-c6227db76b6e?q=80&w=1600&auto=format&fit=crop'],
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    timestamp: Date.now()
};
