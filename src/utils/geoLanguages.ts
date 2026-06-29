export interface StateLanguageMapping {
  state: string;
  primaryLanguage: string; // "en" or native regional language code
  fallbackLanguage: string; // fallback if regional is primary, or vice-versa
  languageName: string;
  scriptName: string;
}

export const STATE_LANGUAGE_MAP: Record<string, StateLanguageMapping> = {
  "Tamil Nadu": {
    state: "Tamil Nadu",
    primaryLanguage: "ta",
    fallbackLanguage: "en",
    languageName: "Tamil",
    scriptName: "தமிழ்"
  },
  "Karnataka": {
    state: "Karnataka",
    primaryLanguage: "kn",
    fallbackLanguage: "en",
    languageName: "Kannada",
    scriptName: "ಕನ್ನಡ"
  },
  "Kerala": {
    state: "Kerala",
    primaryLanguage: "ml",
    fallbackLanguage: "en",
    languageName: "Malayalam",
    scriptName: "മലയാളം"
  },
  "Andhra Pradesh": {
    state: "Andhra Pradesh",
    primaryLanguage: "te",
    fallbackLanguage: "en",
    languageName: "Telugu",
    scriptName: "తెలుగు"
  },
  "Telangana": {
    state: "Telangana",
    primaryLanguage: "te",
    fallbackLanguage: "en",
    languageName: "Telugu",
    scriptName: "తెలుగు"
  },
  "Maharashtra": {
    state: "Maharashtra",
    primaryLanguage: "mr",
    fallbackLanguage: "en",
    languageName: "Marathi",
    scriptName: "मराठी"
  },
  "West Bengal": {
    state: "West Bengal",
    primaryLanguage: "bn",
    fallbackLanguage: "en",
    languageName: "Bengali",
    scriptName: "বাংলা"
  },
  "Punjab": {
    state: "Punjab",
    primaryLanguage: "pa",
    fallbackLanguage: "en",
    languageName: "Punjabi",
    scriptName: "ਪੰਜਾਬੀ"
  },
  "Gujarat": {
    state: "Gujarat",
    primaryLanguage: "gu",
    fallbackLanguage: "en",
    languageName: "Gujarati",
    scriptName: "ગુજરાતી"
  },
  "Odisha": {
    state: "Odisha",
    primaryLanguage: "or",
    fallbackLanguage: "en",
    languageName: "Odia",
    scriptName: "ଓଡ଼ିଆ"
  },
  "Assam": {
    state: "Assam",
    primaryLanguage: "as",
    fallbackLanguage: "en",
    languageName: "Assamese",
    scriptName: "অসমীয়া"
  },
  "Goa": {
    state: "Goa",
    primaryLanguage: "mr", // Use Marathi/English for Goa regional script mapping
    fallbackLanguage: "en",
    languageName: "Marathi",
    scriptName: "मराठी"
  },
  // Hindi Belt states / Others (Default to English primary, Hindi fallback)
  "Delhi": {
    state: "Delhi",
    primaryLanguage: "en",
    fallbackLanguage: "hi",
    languageName: "Hindi",
    scriptName: "हिन्दी"
  },
  "Uttar Pradesh": {
    state: "Uttar Pradesh",
    primaryLanguage: "en",
    fallbackLanguage: "hi",
    languageName: "Hindi",
    scriptName: "हिन्दी"
  },
  "Madhya Pradesh": {
    state: "Madhya Pradesh",
    primaryLanguage: "en",
    fallbackLanguage: "hi",
    languageName: "Hindi",
    scriptName: "हिन्दी"
  },
  "Haryana": {
    state: "Haryana",
    primaryLanguage: "en",
    fallbackLanguage: "hi",
    languageName: "Hindi",
    scriptName: "हिन्दी"
  },
  "Rajasthan": {
    state: "Rajasthan",
    primaryLanguage: "en",
    fallbackLanguage: "hi",
    languageName: "Hindi",
    scriptName: "हिन्दी"
  },
  "Bihar": {
    state: "Bihar",
    primaryLanguage: "en",
    fallbackLanguage: "hi",
    languageName: "Hindi",
    scriptName: "हिन्दी"
  },
  "Chhattisgarh": {
    state: "Chhattisgarh",
    primaryLanguage: "en",
    fallbackLanguage: "hi",
    languageName: "Hindi",
    scriptName: "हिन्दी"
  },
  "Jharkhand": {
    state: "Jharkhand",
    primaryLanguage: "en",
    fallbackLanguage: "hi",
    languageName: "Hindi",
    scriptName: "हिन्दी"
  },
  "Himachal Pradesh": {
    state: "Himachal Pradesh",
    primaryLanguage: "en",
    fallbackLanguage: "hi",
    languageName: "Hindi",
    scriptName: "हिन्दी"
  },
  "Uttarakhand": {
    state: "Uttarakhand",
    primaryLanguage: "en",
    fallbackLanguage: "hi",
    languageName: "Hindi",
    scriptName: "हिन्दी"
  },
  "Jammu and Kashmir": {
    state: "Jammu and Kashmir",
    primaryLanguage: "en",
    fallbackLanguage: "hi",
    languageName: "Hindi",
    scriptName: "हिन्दी"
  },
  "Ladakh": {
    state: "Ladakh",
    primaryLanguage: "en",
    fallbackLanguage: "hi",
    languageName: "Hindi",
    scriptName: "हिन्दी"
  },
  "Puducherry": {
    state: "Puducherry",
    primaryLanguage: "ta",
    fallbackLanguage: "en",
    languageName: "Tamil",
    scriptName: "தமிழ்"
  }
};

interface GeoCenter {
  state: string;
  lat: number;
  lng: number;
}

// Geographical approximate center points for states in India to match nearest state
const STATE_CENTERS: GeoCenter[] = [
  { state: "Tamil Nadu", lat: 11.1271, lng: 78.6569 },
  { state: "Karnataka", lat: 15.3173, lng: 75.7139 },
  { state: "Kerala", lat: 10.8505, lng: 76.2711 },
  { state: "Andhra Pradesh", lat: 15.9129, lng: 79.7400 },
  { state: "Telangana", lat: 18.1124, lng: 79.0193 },
  { state: "Maharashtra", lat: 19.7515, lng: 75.7139 },
  { state: "West Bengal", lat: 22.9868, lng: 87.8550 },
  { state: "Punjab", lat: 31.1471, lng: 75.3412 },
  { state: "Gujarat", lat: 22.2587, lng: 71.1924 },
  { state: "Odisha", lat: 20.9517, lng: 85.0985 },
  { state: "Assam", lat: 26.2006, lng: 92.9376 },
  { state: "Goa", lat: 15.2993, lng: 74.1240 },
  { state: "Delhi", lat: 28.7041, lng: 77.1025 },
  { state: "Uttar Pradesh", lat: 26.8467, lng: 80.9462 },
  { state: "Madhya Pradesh", lat: 22.9734, lng: 78.6569 },
  { state: "Haryana", lat: 29.0588, lng: 76.0856 },
  { state: "Rajasthan", lat: 27.0238, lng: 74.2179 },
  { state: "Bihar", lat: 25.0961, lng: 85.3131 },
  { state: "Chhattisgarh", lat: 21.2787, lng: 81.8661 },
  { state: "Jharkhand", lat: 23.6102, lng: 85.2799 },
  { state: "Himachal Pradesh", lat: 31.1048, lng: 77.1734 },
  { state: "Uttarakhand", lat: 30.0668, lng: 79.0193 },
  { state: "Jammu and Kashmir", lat: 33.7782, lng: 76.5762 },
  { state: "Ladakh", lat: 34.1526, lng: 77.5771 }
];

interface StateBoundingBox {
  state: string;
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

// Approximate coordinate boundaries for states
const STATE_BOUNDS: StateBoundingBox[] = [
  { state: "Tamil Nadu", minLat: 8.0, maxLat: 13.5, minLng: 76.0, maxLng: 80.5 },
  { state: "Karnataka", minLat: 11.5, maxLat: 18.5, minLng: 74.0, maxLng: 78.5 },
  { state: "Kerala", minLat: 8.0, maxLat: 12.8, minLng: 74.5, maxLng: 77.5 },
  { state: "Andhra Pradesh", minLat: 12.6, maxLat: 19.2, minLng: 76.7, maxLng: 84.8 },
  { state: "Telangana", minLat: 15.8, maxLat: 19.9, minLng: 77.1, maxLng: 81.8 },
  { state: "Maharashtra", minLat: 15.6, maxLat: 22.0, minLng: 72.6, maxLng: 80.9 },
  { state: "Gujarat", minLat: 20.1, maxLat: 24.7, minLng: 68.1, maxLng: 74.5 },
  { state: "Goa", minLat: 14.8, maxLat: 15.8, minLng: 73.6, maxLng: 74.3 },
  { state: "West Bengal", minLat: 21.5, maxLat: 27.3, minLng: 85.7, maxLng: 89.9 },
  { state: "Odisha", minLat: 17.8, maxLat: 22.5, minLng: 81.3, maxLng: 87.5 },
  { state: "Assam", minLat: 24.1, maxLat: 28.0, minLng: 89.7, maxLng: 96.1 },
  { state: "Punjab", minLat: 29.5, maxLat: 32.5, minLng: 73.8, maxLng: 77.0 },
  { state: "Delhi", minLat: 28.4, maxLat: 28.9, minLng: 76.8, maxLng: 77.4 },
  { state: "Uttar Pradesh", minLat: 23.8, maxLat: 30.4, minLng: 77.1, maxLng: 84.7 },
  { state: "Rajasthan", minLat: 23.0, maxLat: 30.2, minLng: 69.5, maxLng: 78.3 },
  { state: "Madhya Pradesh", minLat: 21.1, maxLat: 26.9, minLng: 74.0, maxLng: 82.8 },
  { state: "Bihar", minLat: 24.3, maxLat: 27.5, minLng: 83.3, maxLng: 88.3 },
  { state: "Haryana", minLat: 27.6, maxLat: 31.2, minLng: 74.4, maxLng: 77.6 }
];

/**
 * Resolves an Indian state name and language mapping from latitude & longitude
 */
export function resolveStateFromCoords(lat: number, lng: number): StateLanguageMapping {
  // 1. Try strict bounding box matching first
  const matchedStates = STATE_BOUNDS.filter(
    (b) => lat >= b.minLat && lat <= b.maxLat && lng >= b.minLng && lng <= b.maxLng
  );

  if (matchedStates.length === 1) {
    const stateName = matchedStates[0].state;
    if (STATE_LANGUAGE_MAP[stateName]) {
      return STATE_LANGUAGE_MAP[stateName];
    }
  }

  // 2. If no unique bounding box match, find the nearest center point
  let nearestStateName = "Karnataka"; // Safe default
  let minDistance = Infinity;

  for (const center of STATE_CENTERS) {
    const d = Math.sqrt(Math.pow(lat - center.lat, 2) + Math.pow(lng - center.lng, 2));
    if (d < minDistance) {
      minDistance = d;
      nearestStateName = center.state;
    }
  }

  return STATE_LANGUAGE_MAP[nearestStateName] || STATE_LANGUAGE_MAP["Karnataka"];
}
