import { STATE_LANGUAGE_MAP, StateLanguageMapping } from "./geoLanguages";
import { CITIES_CONFIG, CityInfo } from "./geo";

export interface DecodedLocation {
  pincode: string;
  region: string;
  state: string;
  languageCode: "en" | "kn" | "ta" | "ml" | "te" | "mr" | "hi" | "bn" | "pa" | "gu";
  languageName: string;
  scriptName: string;
  coordinates: { lat: number; lng: number };
  ward: string;
  district: string;
}

/**
 * Validates if the given string is a valid 6-digit Indian PIN Code.
 */
export function isValidPincode(pincode: string): boolean {
  return /^[1-9][0-9]{5}$/.test(pincode.trim());
}

/**
 * Decodes an Indian PIN Code to resolve Region, State, Language and Coordinates.
 * This acts as a reliable failsafe location engine when GPS is denied or unavailable.
 */
export function decodePincode(pincode: string): DecodedLocation | null {
  const pin = pincode.trim();
  if (!isValidPincode(pin)) return null;

  const prefix = parseInt(pin.substring(0, 2), 10);
  const prefix3 = parseInt(pin.substring(0, 3), 10);

  // Default fallbacks
  let region = "Bengaluru";
  let stateName = "Karnataka";
  let coords = { lat: 12.9716, lng: 77.5946 };
  let ward = "Ward 42 - Shantala Nagar";
  let district = "Bengaluru";

  // Detailed Rule-based PIN Code Routing
  if (pin.startsWith("110")) {
    region = "Delhi";
    stateName = "Delhi";
    coords = { lat: 28.7041, lng: 77.1025 };
    ward = "Central Ward - Connaught Place";
    district = "New Delhi";
  } else if (prefix >= 12 && prefix <= 13) {
    region = "Gurugram";
    stateName = "Haryana";
    coords = { lat: 28.4595, lng: 77.0266 };
    ward = "Ward 15 - DLF Phase 3";
    district = "Gurugram";
  } else if (prefix >= 14 && prefix <= 16) {
    region = "Ludhiana";
    stateName = "Punjab";
    coords = { lat: 30.9010, lng: 75.8573 };
    ward = "Ward 22 - Civil Lines";
    district = "Ludhiana";
  } else if (prefix === 17) {
    region = "Shimla";
    stateName = "Himachal Pradesh";
    coords = { lat: 31.1048, lng: 77.1734 };
    ward = "Ward 5 - Mall Road";
    district = "Shimla";
  } else if (prefix >= 18 && prefix <= 19) {
    region = "Srinagar";
    stateName = "Jammu and Kashmir";
    coords = { lat: 34.0837, lng: 74.7973 };
    ward = "Ward 10 - Lal Chowk";
    district = "Srinagar";
  } else if (prefix >= 20 && prefix <= 28) {
    // Check for Meerut (250xxx) and Hapur (245xxx)
    if (pin.startsWith("250")) {
      region = "Meerut";
      stateName = "Uttar Pradesh";
      const conf = CITIES_CONFIG["Meerut"];
      coords = conf ? { lat: conf.lat, lng: conf.lng } : { lat: 28.9845, lng: 77.7064 };
      ward = conf?.wards[0] || "Ward 18 - Shatabdi Nagar";
      district = "Meerut";
    } else if (pin.startsWith("245")) {
      region = "Hapur";
      stateName = "Uttar Pradesh";
      const conf = CITIES_CONFIG["Hapur"];
      coords = conf ? { lat: conf.lat, lng: conf.lng } : { lat: 28.7306, lng: 77.7759 };
      ward = conf?.wards[0] || "Hapur Central Ward";
      district = "Hapur";
    } else {
      region = "Lucknow";
      stateName = "Uttar Pradesh";
      coords = { lat: 26.8467, lng: 80.9462 };
      ward = "Ward 8 - Hazratganj";
      district = "Lucknow";
    }
  } else if (prefix >= 30 && prefix <= 34) {
    region = "Jaipur";
    stateName = "Rajasthan";
    coords = { lat: 26.9124, lng: 75.7873 };
    ward = "Ward 12 - C-Scheme";
    district = "Jaipur";
  } else if (prefix >= 36 && prefix <= 39) {
    region = "Ahmedabad";
    stateName = "Gujarat";
    coords = { lat: 23.0225, lng: 72.5714 };
    ward = "Ward 4 - Satellite";
    district = "Ahmedabad";
  } else if (prefix >= 40 && prefix <= 44) {
    if (prefix3 === 403) {
      region = "Panaji";
      stateName = "Goa";
      coords = { lat: 15.4909, lng: 73.8278 };
      ward = "Ward 2 - Miramar";
      district = "North Goa";
    } else {
      // Check for Mumbai (400xxx)
      if (pin.startsWith("400")) {
        region = "Mumbai";
        stateName = "Maharashtra";
        const conf = CITIES_CONFIG["Mumbai"];
        coords = conf ? { lat: conf.lat, lng: conf.lng } : { lat: 19.0760, lng: 72.8777 };
        ward = conf?.wards[0] || "Ward H West - Bandra";
        district = "Mumbai City";
      } else {
        region = "Pune";
        stateName = "Maharashtra";
        coords = { lat: 18.5204, lng: 73.8567 };
        ward = "Ward 5 - Koregaon Park";
        district = "Pune";
      }
    }
  } else if (prefix >= 45 && prefix <= 48) {
    region = "Bhopal";
    stateName = "Madhya Pradesh";
    coords = { lat: 23.2599, lng: 77.4126 };
    ward = "Ward 12 - Arera Colony";
    district = "Bhopal";
  } else if (prefix === 49) {
    region = "Raipur";
    stateName = "Chhattisgarh";
    coords = { lat: 21.2514, lng: 81.6296 };
    ward = "Ward 3 - Civil Lines";
    district = "Raipur";
  } else if (prefix >= 50 && prefix <= 53) {
    if (pin.startsWith("500")) {
      region = "Hyderabad";
      stateName = "Telangana";
      const conf = CITIES_CONFIG["Hyderabad"];
      coords = conf ? { lat: conf.lat, lng: conf.lng } : { lat: 17.3850, lng: 78.4867 };
      ward = conf?.wards[0] || "Ward 95 - Jubilee Hills";
      district = "Hyderabad";
    } else {
      region = "Visakhapatnam";
      stateName = "Andhra Pradesh";
      coords = { lat: 17.6868, lng: 83.2185 };
      ward = "Ward 15 - Gajuwaka";
      district = "Visakhapatnam";
    }
  } else if (prefix >= 56 && prefix <= 59) {
    if (pin.startsWith("560")) {
      region = "Bengaluru";
      stateName = "Karnataka";
      const conf = CITIES_CONFIG["Bengaluru"];
      coords = conf ? { lat: conf.lat, lng: conf.lng } : { lat: 12.9716, lng: 77.5946 };
      ward = conf?.wards[0] || "Ward 42 - Shantala Nagar";
      district = "Bengaluru";
    } else if (pin.startsWith("573")) {
      region = "Hassan";
      stateName = "Karnataka";
      const conf = CITIES_CONFIG["Hassan"];
      coords = conf ? { lat: conf.lat, lng: conf.lng } : { lat: 13.0072, lng: 76.1026 };
      ward = conf?.wards[0] || "Ward 12 - Arasikere Road";
      district = "Hassan";
    } else if (pin.startsWith("572")) {
      region = "Tumakuru";
      stateName = "Karnataka";
      const conf = CITIES_CONFIG["Tumakuru"];
      coords = conf ? { lat: conf.lat, lng: conf.lng } : { lat: 13.3409, lng: 77.1006 };
      ward = conf?.wards[0] || "Ward 4 - Siddaganga";
      district = "Tumakuru";
    } else {
      region = "Mysuru";
      stateName = "Karnataka";
      coords = { lat: 12.2958, lng: 76.6394 };
      ward = "Ward 8 - Gokulam";
      district = "Mysuru";
    }
  } else if (prefix >= 60 && prefix <= 64) {
    if (prefix3 === 605) {
      region = "Puducherry";
      stateName = "Puducherry";
      coords = { lat: 11.9416, lng: 79.8083 };
      ward = "Ward 1 - White Town";
      district = "Puducherry";
    } else if (pin.startsWith("600")) {
      region = "Chennai";
      stateName = "Tamil Nadu";
      const conf = CITIES_CONFIG["Chennai"];
      coords = conf ? { lat: conf.lat, lng: conf.lng } : { lat: 13.0827, lng: 80.2707 };
      ward = conf?.wards[0] || "Ward 112 - Mylapore";
      district = "Chennai";
    } else if (pin.startsWith("635")) {
      region = "Hosur";
      stateName = "Tamil Nadu";
      const conf = CITIES_CONFIG["Hosur"];
      coords = conf ? { lat: conf.lat, lng: conf.lng } : { lat: 12.7409, lng: 77.8253 };
      ward = conf?.wards[0] || "Ward 4 - Begur";
      district = "Krishnagiri";
    } else if (pin.startsWith("636")) {
      region = "Salem";
      stateName = "Tamil Nadu";
      const conf = CITIES_CONFIG["Salem"];
      coords = conf ? { lat: conf.lat, lng: conf.lng } : { lat: 11.6643, lng: 78.1460 };
      ward = conf?.wards[0] || "Ward 10 - Salem Junction";
      district = "Salem";
    } else {
      region = "Coimbatore";
      stateName = "Tamil Nadu";
      coords = { lat: 11.0168, lng: 76.9558 };
      ward = "Ward 12 - RS Puram";
      district = "Coimbatore";
    }
  } else if (prefix >= 67 && prefix <= 69) {
    if (pin.startsWith("682")) {
      region = "Kochi";
      stateName = "Kerala";
      const conf = CITIES_CONFIG["Kochi"];
      coords = conf ? { lat: conf.lat, lng: conf.lng } : { lat: 9.9312, lng: 76.2673 };
      ward = conf?.wards[0] || "Division 60 - Fort Kochi";
      district = "Ernakulam";
    } else if (pin.startsWith("688")) {
      region = "Alappuzha";
      stateName = "Kerala";
      const conf = CITIES_CONFIG["Alappuzha"];
      coords = conf ? { lat: conf.lat, lng: conf.lng } : { lat: 9.4981, lng: 76.3388 };
      ward = conf?.wards[0] || "Division 4 - Punnamada";
      district = "Alappuzha";
    } else {
      region = "Trivandrum";
      stateName = "Kerala";
      coords = { lat: 8.5241, lng: 76.9366 };
      ward = "Ward 25 - Kowdiar";
      district = "Thiruvananthapuram";
    }
  } else if (prefix >= 70 && prefix <= 74) {
    region = "Kolkata";
    stateName = "West Bengal";
    coords = { lat: 22.5726, lng: 88.3639 };
    ward = "Ward 63 - Park Street";
    district = "Kolkata";
  } else if (prefix >= 75 && prefix <= 77) {
    region = "Bhubaneswar";
    stateName = "Odisha";
    coords = { lat: 20.2961, lng: 85.8245 };
    ward = "Ward 10 - Saheed Nagar";
    district = "Khurda";
  } else if (pin.startsWith("78")) {
    region = "Guwahati";
    stateName = "Assam";
    coords = { lat: 26.1445, lng: 91.7362 };
    ward = "Ward 20 - Dispur";
    district = "Kamrup Metropolitan";
  } else if (pin.startsWith("79")) {
    region = "Shillong";
    stateName = "Meghalaya";
    coords = { lat: 25.5788, lng: 91.8933 };
    ward = "Ward 3 - Police Bazar";
    district = "East Khasi Hills";
  } else if (prefix >= 80 && prefix <= 85) {
    region = "Patna";
    stateName = "Bihar";
    coords = { lat: 25.5941, lng: 85.1376 };
    ward = "Ward 14 - Fraser Road";
    district = "Patna";
  } else if (prefix3 >= 810 && prefix3 <= 839) {
    region = "Ranchi";
    stateName = "Jharkhand";
    coords = { lat: 23.3441, lng: 85.3096 };
    ward = "Ward 8 - Lalpur";
    district = "Ranchi";
  }

  // Get state language config from the store
  const mapping = STATE_LANGUAGE_MAP[stateName] || STATE_LANGUAGE_MAP["Karnataka"];
  
  // Cast language code to supported types in translations (default to "en" if not directly supported)
  const availableLanguages = ["en", "kn", "ta", "ml", "te", "mr", "hi", "bn", "pa", "gu"];
  const rawLang = mapping.primaryLanguage === "en" ? mapping.fallbackLanguage : mapping.primaryLanguage;
  const languageCode = (availableLanguages.includes(rawLang) ? rawLang : "en") as any;

  return {
    pincode: pin,
    region,
    state: stateName,
    languageCode,
    languageName: mapping.languageName,
    scriptName: mapping.scriptName,
    coordinates: coords,
    ward,
    district
  };
}
