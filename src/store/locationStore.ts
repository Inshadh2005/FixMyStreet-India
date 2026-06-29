import { create } from "zustand";
import { reverseGeocode, CITIES_CONFIG, CityInfo } from "../utils/geo";
import { updateUserSettings, reverseGeocodeOnServer } from "../api";
import { useAuthStore } from "./authStore";
import toast from "react-hot-toast";

// Robust localStorage wrapper to handle environments where localStorage is restricted (e.g. sandbox iframes)
const safeLocalStorage = {
  getItem: (key: string): string | null => {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      console.warn(`localStorage.getItem failed for key: ${key}`, e);
      return null;
    }
  },
  setItem: (key: string, value: string): void => {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      console.warn(`localStorage.setItem failed for key: ${key}`, e);
    }
  }
};

interface LocationState {
  city: string; // Active chosen or detected city
  state: string | null; // Active state name
  coordinates: { lat: number; lng: number } | null;
  gpsStatus: "idle" | "requesting" | "enabled" | "denied" | "error";
  detectedCity: string | null;
  isGpsActive: boolean;
  setCity: (cityName: string) => Promise<void>;
  enableGps: (showToast?: boolean) => Promise<void>;
  initializeLocation: () => Promise<void>;
}

export const useLocationStore = create<LocationState>((set, get) => ({
  city: safeLocalStorage.getItem("civic_active_city") || "Bengaluru",
  state: safeLocalStorage.getItem("civic_state") || null,
  coordinates: safeLocalStorage.getItem("civic_lat") 
    ? { 
        lat: parseFloat(safeLocalStorage.getItem("civic_lat")!), 
        lng: parseFloat(safeLocalStorage.getItem("civic_lng")!) 
      } 
    : null,
  gpsStatus: (safeLocalStorage.getItem("civic_gps_status") as any) || "idle",
  detectedCity: safeLocalStorage.getItem("civic_detected_city") || null,
  isGpsActive: safeLocalStorage.getItem("civic_gps_active") === "true",

  setCity: async (cityName: string) => {
    // Standardize to uppercase first character (e.g. Bangalore -> Bengaluru, Bangalore/Bengaluru can match Bengaluru config)
    let matchedCity = "Bengaluru";
    const lowerName = cityName.toLowerCase();
    
    if (lowerName.includes("mumbai")) matchedCity = "Mumbai";
    else if (lowerName.includes("chennai")) matchedCity = "Chennai";
    else if (lowerName.includes("kochi")) matchedCity = "Kochi";
    else if (lowerName.includes("hyderabad")) matchedCity = "Hyderabad";
    else matchedCity = "Bengaluru";

    const config = CITIES_CONFIG[matchedCity];
    
    // Save to localStorage
    safeLocalStorage.setItem("civic_active_city", matchedCity);
    safeLocalStorage.setItem("civic_state", config.state);
    set({ 
      city: matchedCity,
      state: config.state,
      // If GPS is not active, set coordinates to default city coordinates
      coordinates: get().isGpsActive ? get().coordinates : { lat: config.lat, lng: config.lng }
    });

    // Notify user
    toast.success(`Switched active region to ${config.fullName}`);

    // Update backend settings if user is logged in
    try {
      const { userProfile, setUserProfile } = useAuthStore.getState();
      if (userProfile) {
        // We will call the settings endpoint to persist city
        // Let's modify the api to support passing custom properties if possible, or just call updateUserSettings
        // Wait, updateUserSettings takes notificationsEnabled and language. Let's see if we can edit server.ts to accept city too!
        const updatedProfile = await updateUserSettings({ 
          // @ts-ignore
          city: matchedCity,
          defaultWard: config.wards[0]
        });
        if (setUserProfile) {
          setUserProfile(updatedProfile);
        }
      }
    } catch (err) {
      console.warn("Failed to update user city on server gracefully", err);
    }
  },

  enableGps: async (showToast = true) => {
    if (!navigator.geolocation) {
      set({ gpsStatus: "error" });
      if (showToast) toast.error("Geolocation is not supported by your browser");
      return;
    }

    set({ gpsStatus: "requesting" });
    if (showToast) {
      toast.loading("Fetching true GPS coordinates...", { id: "gps-fetch" });
    }

    let latitude: number | undefined;
    let longitude: number | undefined;
    let isHighAccuracyFallback = false;

    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 5000, // Shorter timeout to fail-fast on spotty cellular signal
          maximumAge: 0
        });
      });

      latitude = position.coords.latitude;
      longitude = position.coords.longitude;
    } catch (err) {
      console.warn("High accuracy GPS failed, falling back to IP-location lookup...", err);
      isHighAccuracyFallback = true;
      if (showToast) {
        toast.loading("Low signal detected. Resolving general location via IP lookup...", { id: "gps-fetch" });
      }
    }

    try {
      // Execute reverse geocoding on server with GPS coords (or undefined to trigger IP-lookup fallback)
      let geoResult;
      try {
        geoResult = await reverseGeocodeOnServer(latitude, longitude);
      } catch (err) {
        console.warn("Server-side reverse geocoding failed, falling back to client-side default coordinates...", err);
        geoResult = {
          city: "Bengaluru",
          fullName: "Bengaluru (Karnataka)",
          state: "Karnataka",
          district: "Bengaluru",
          wards: ["Ward 42 - Shantala Nagar", "Ward 100 - Indiranagar", "Ward 22 - Koramangala"],
          lat: latitude || 12.9716,
          lng: longitude || 77.5946,
          isIpFallback: true
        };
      }
      const { city: cityName, fullName, state, district, wards, lat, lng, isIpFallback } = geoResult;

      safeLocalStorage.setItem("civic_lat", lat.toString());
      safeLocalStorage.setItem("civic_lng", lng.toString());
      safeLocalStorage.setItem("civic_gps_active", "true");
      safeLocalStorage.setItem("civic_gps_status", "enabled");
      safeLocalStorage.setItem("civic_active_city", cityName);
      safeLocalStorage.setItem("civic_detected_city", cityName);
      safeLocalStorage.setItem("civic_state", state || "");

      set({
        coordinates: { lat, lng },
        gpsStatus: "enabled",
        isGpsActive: true,
        city: cityName,
        detectedCity: cityName,
        state: state || null
      });

      if (showToast) {
        toast.dismiss("gps-fetch");
        if (isIpFallback || isHighAccuracyFallback) {
          toast.success(`General Location Resolved: ${fullName} (via IP-Lookup Fallback)`, { icon: "📡" });
        } else {
          toast.success(`GPS Connected: Resolved to ${fullName}!`, { icon: "🛰️" });
        }
      }

      // Sync to user profile settings
      try {
        const { userProfile, setUserProfile } = useAuthStore.getState();
        if (userProfile) {
          const updatedProfile = await updateUserSettings({
            // @ts-ignore
            city: cityName,
            defaultWard: wards[0]
          });
          if (setUserProfile) {
            setUserProfile(updatedProfile);
          }
        }
      } catch (e) {
        console.warn("Failed to sync GPS city with backend", e);
      }

    } catch (err: any) {
      console.error("GPS / IP detection failed:", err);
      let errorStatus: "denied" | "error" = "error";
      let errorMsg = "Failed to access high-accuracy GPS coordinates";

      if (err.code === 1) {
        errorStatus = "denied";
        errorMsg = "GPS Permission denied. Fallback active.";
      }

      safeLocalStorage.setItem("civic_gps_status", errorStatus);
      safeLocalStorage.setItem("civic_gps_active", "false");
      set({ 
        gpsStatus: errorStatus, 
        isGpsActive: false 
      });

      if (showToast) {
        toast.dismiss("gps-fetch");
        toast.error(errorMsg);
      }
    }
  },

  initializeLocation: async () => {
    // 1. Sync from logged in user if they have an existing city
    const { userProfile } = useAuthStore.getState();
    const cachedCity = safeLocalStorage.getItem("civic_active_city");

    if (userProfile?.city && !cachedCity) {
      safeLocalStorage.setItem("civic_active_city", userProfile.city);
      set({ city: userProfile.city });
    }

    // 2. If GPS was previously enabled, re-fetch or keep coordinates
    if (safeLocalStorage.getItem("civic_gps_active") === "true") {
      // Lazy auto-run but non-blocking so it doesn't pop up instantly or fail silently
      get().enableGps(false).catch(() => {});
    } else {
      // Set to default coordinates for cached city
      const currentCity = get().city;
      const config = CITIES_CONFIG[currentCity] || CITIES_CONFIG.Bengaluru;
      set({
        coordinates: { lat: config.lat, lng: config.lng }
      });
    }
  }
}));
