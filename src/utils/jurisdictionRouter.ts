import { CITIES_CONFIG, reverseGeocode } from "./geo";

export type JurisdictionType = "metro" | "nagarpalika" | "panchayat";

export interface JurisdictionInfo {
  type: JurisdictionType;
  authorityName: string;
  shortName: string;
  officialDesignation: string; // e.g. Ward Commissioner, Chief Officer, Panchayat President
  waterSewageAuthority: string; // e.g. CMWSSB, BWSSB, Gram Panchayat Water Dept
  subdivisionLabel: string; // e.g. "Ward", "Division", "Block"
  citizenCharterUrl: string;
  exportPrefix: string;
}

// Map each city in CITIES_CONFIG to its specific jurisdiction type and details
export const CITY_JURISDICTION_MAP: Record<string, JurisdictionInfo> = {
  Bengaluru: {
    type: "metro",
    authorityName: "Bruhat Bengaluru Mahanagara Palike (BBMP)",
    shortName: "BBMP",
    officialDesignation: "Ward Commissioner",
    waterSewageAuthority: "BWSSB (Sewage & Water Board)",
    subdivisionLabel: "Ward",
    citizenCharterUrl: "https://bbmp.gov.in",
    exportPrefix: "BBMP"
  },
  Chennai: {
    type: "metro",
    authorityName: "Greater Chennai Corporation (GCC)",
    shortName: "GCC",
    officialDesignation: "Zone Commissioner",
    waterSewageAuthority: "CMWSSB (Chennai Water Supply)",
    subdivisionLabel: "Ward",
    citizenCharterUrl: "https://chennaicorporation.gov.in",
    exportPrefix: "GCC"
  },
  Kochi: {
    type: "metro",
    authorityName: "Kochi Municipal Corporation (KMC)",
    shortName: "KMC",
    officialDesignation: "Division Commissioner",
    waterSewageAuthority: "KWA (Kerala Water Authority)",
    subdivisionLabel: "Division",
    citizenCharterUrl: "https://kochicorporation.lsgkerala.gov.in",
    exportPrefix: "KMC"
  },
  Hyderabad: {
    type: "metro",
    authorityName: "Greater Hyderabad Municipal Corporation (GHMC)",
    shortName: "GHMC",
    officialDesignation: "Zonal Commissioner",
    waterSewageAuthority: "HMWSSB (Water Board)",
    subdivisionLabel: "Ward",
    citizenCharterUrl: "https://ghmc.gov.in",
    exportPrefix: "GHMC"
  },
  Mumbai: {
    type: "metro",
    authorityName: "Brihanmumbai Municipal Corporation (BMC)",
    shortName: "BMC",
    officialDesignation: "Ward Officer",
    waterSewageAuthority: "MCGM Water Department",
    subdivisionLabel: "Ward",
    citizenCharterUrl: "https://portal.mcgm.gov.in",
    exportPrefix: "BMC"
  },
  Hassan: {
    type: "nagarpalika",
    authorityName: "Hassan City Municipal Council (CMC)",
    shortName: "Hassan CMC",
    officialDesignation: "Chief Officer",
    waterSewageAuthority: "CMC Water Supply Wing",
    subdivisionLabel: "Ward",
    citizenCharterUrl: "https://hassancity.mrc.gov.in",
    exportPrefix: "Hassan_CMC"
  },
  Hosur: {
    type: "nagarpalika",
    authorityName: "Hosur Municipal Corporation",
    shortName: "Hosur Corporation",
    officialDesignation: "Municipal Commissioner",
    waterSewageAuthority: "Hosur Municipal Water Division",
    subdivisionLabel: "Ward",
    citizenCharterUrl: "https://www.hosurcorporation.com",
    exportPrefix: "Hosur_Corp"
  },
  Meerut: {
    type: "nagarpalika",
    authorityName: "Meerut Municipal Corporation",
    shortName: "Meerut Nagar Nigam",
    officialDesignation: "Nagar Nigam Commissioner",
    waterSewageAuthority: "Jal Kal Vibhag Meerut",
    subdivisionLabel: "Ward",
    citizenCharterUrl: "https://meerutnagarnigam.in",
    exportPrefix: "Meerut_NN"
  },
  Salem: {
    type: "nagarpalika",
    authorityName: "Salem Municipal Corporation",
    shortName: "Salem Corporation",
    officialDesignation: "Corporation Commissioner",
    waterSewageAuthority: "Salem SMC Water Supply",
    subdivisionLabel: "Ward",
    citizenCharterUrl: "https://salemcorporation.gov.in",
    exportPrefix: "Salem_SMC"
  },
  Tumakuru: {
    type: "nagarpalika",
    authorityName: "Tumakuru City Corporation",
    shortName: "Tumakuru Corporation",
    officialDesignation: "City Commissioner",
    waterSewageAuthority: "TCC Water Works Dept",
    subdivisionLabel: "Ward",
    citizenCharterUrl: "https://tumakurucity.mrc.gov.in",
    exportPrefix: "Tumakuru_Corp"
  },
  Hapur: {
    type: "panchayat",
    authorityName: "Hapur Gram Panchayat",
    shortName: "Hapur Panchayat",
    officialDesignation: "Panchayat President (Sarpanch)",
    waterSewageAuthority: "Rural Water Supply & Sanitation Scheme",
    subdivisionLabel: "Block",
    citizenCharterUrl: "https://panchayatiraj.up.nic.in",
    exportPrefix: "Hapur_Panchayat"
  },
  Alappuzha: {
    type: "panchayat",
    authorityName: "Alappuzha Gram Panchayat",
    shortName: "Alappuzha Panchayat",
    officialDesignation: "Panchayat Secretary",
    waterSewageAuthority: "KWA Panchayat Supply Division",
    subdivisionLabel: "Block",
    citizenCharterUrl: "https://lsgkerala.gov.in/alappuzha",
    exportPrefix: "Alappuzha_Panchayat"
  }
};

export const NHAI_JURISDICTION: JurisdictionInfo = {
  type: "metro",
  authorityName: "National Highways Authority of India (NHAI)",
  shortName: "NHAI",
  officialDesignation: "NHAI Highway Maintenance Wing",
  waterSewageAuthority: "State PWD Infrastructure Division",
  subdivisionLabel: "Highway Corridor",
  citizenCharterUrl: "https://nhai.gov.in",
  exportPrefix: "NHAI"
};

export function getDistanceToNearestCity(lat: number, lng: number): number {
  let minDistance = Infinity;
  const R = 6371; // Earth's radius in km

  for (const city of Object.values(CITIES_CONFIG)) {
    const dLat = (lat - city.lat) * Math.PI / 180;
    const dLng = (lng - city.lng) * Math.PI / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(city.lat * Math.PI / 180) *
        Math.cos(lat * Math.PI / 180) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distanceKm = R * c;
    if (distanceKm < minDistance) {
      minDistance = distanceKm;
    }
  }
  return minDistance;
}

/**
 * Gets jurisdiction routing info based on active coordinates or the active city name.
 */
export function getJurisdictionInfo(
  city: string,
  coordinates?: { lat: number; lng: number } | null,
  category?: string
): JurisdictionInfo {
  if (category === "highway_transit" || city === "NHAI Transit Zone" || city?.includes("NHAI")) {
    return NHAI_JURISDICTION;
  }

  if (coordinates) {
    const distanceToNearest = getDistanceToNearestCity(coordinates.lat, coordinates.lng);
    // If it is more than 15km from any city center, automatically route to NHAI
    if (distanceToNearest > 15) {
      return NHAI_JURISDICTION;
    }
  }

  let matchedCity = city || "Bengaluru";

  // If live GPS coordinates are available, find the nearest city
  if (coordinates) {
    const geoCity = reverseGeocode(coordinates.lat, coordinates.lng);
    if (geoCity && geoCity.name) {
      matchedCity = geoCity.name;
    }
  }

  return CITY_JURISDICTION_MAP[matchedCity] || CITY_JURISDICTION_MAP.Bengaluru;
}
