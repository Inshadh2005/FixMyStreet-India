export interface CityInfo {
  name: string;
  fullName: string;
  state: string;
  district: string;
  wards: string[];
  lat: number;
  lng: number;
  neighborhoods: string[];
}

export const CITIES_CONFIG: Record<string, CityInfo> = {
  Bengaluru: {
    name: "Bengaluru",
    fullName: "Bengaluru (Karnataka)",
    state: "Karnataka",
    district: "Bengaluru",
    wards: [
      "Ward 42 - Shantala Nagar",
      "Ward 100 - Indiranagar",
      "Ward 22 - Koramangala",
      "Ward 85 - Shanthi Nagar",
      "Ward 43 - Richmond Town"
    ],
    lat: 12.9716,
    lng: 77.5946,
    neighborhoods: [
      "Residency Road, Shantala Nagar",
      "100 Feet Road, Indiranagar",
      "80 Feet Road, Koramangala",
      "Richmond Road, Richmond Town",
      "Kanakapura Road, Jayanagar"
    ]
  },
  Chennai: {
    name: "Chennai",
    fullName: "Chennai (Tamil Nadu)",
    state: "Tamil Nadu",
    district: "Chennai",
    wards: [
      "Ward 112 - Mylapore",
      "Ward 179 - Adyar",
      "Ward 104 - Nungambakkam",
      "Ward 122 - T. Nagar",
      "Ward 138 - Velachery"
    ],
    lat: 13.0827,
    lng: 80.2707,
    neighborhoods: [
      "Luz Church Road, Mylapore",
      "Sardar Patel Road, Adyar",
      "Nungambakkam High Road, Nungambakkam",
      "Giri Road, T. Nagar",
      "Velachery Main Road, Velachery"
    ]
  },
  Kochi: {
    name: "Kochi",
    fullName: "Kochi (Kerala)",
    state: "Kerala",
    district: "Ernakulam",
    wards: [
      "Division 60 - Fort Kochi",
      "Division 62 - Mattancherry",
      "Division 15 - Edappally",
      "Division 32 - Kaloor",
      "Division 45 - Ernakulam South"
    ],
    lat: 9.9312,
    lng: 76.2673,
    neighborhoods: [
      "Kallanchery Road, Fort Kochi",
      "Bazaar Road, Mattancherry",
      "Lulu Mall Road, Edappally",
      "Kaloor-Kadavantra Road, Kaloor",
      "MG Road, Ernakulam South"
    ]
  },
  Hyderabad: {
    name: "Hyderabad",
    fullName: "Hyderabad (Telangana)",
    state: "Telangana",
    district: "Hyderabad",
    wards: [
      "Ward 95 - Jubilee Hills",
      "Ward 142 - Gachibowli",
      "Ward 12 - Banjara Hills",
      "Ward 82 - Madhapur",
      "Ward 150 - Begumpet"
    ],
    lat: 17.3850,
    lng: 78.4867,
    neighborhoods: [
      "Road No. 36, Jubilee Hills",
      "ORR Service Road, Gachibowli",
      "Road No. 1, Banjara Hills",
      "Hitech City Main Road, Madhapur",
      "Prakash Nagar, Begumpet"
    ]
  },
  Mumbai: {
    name: "Mumbai",
    fullName: "Mumbai (Maharashtra)",
    state: "Maharashtra",
    district: "Mumbai City",
    wards: [
      "Ward A - Colaba",
      "Ward H West - Bandra",
      "Ward K West - Andheri",
      "Ward G South - Worli",
      "Ward D - Malabar Hill"
    ],
    lat: 19.0760,
    lng: 72.8777,
    neighborhoods: [
      "Colaba Causeway, Nariman Point",
      "Carter Road Promenade, Bandra West",
      "Link Road, Andheri West",
      "Senapati Bapat Marg, Worli",
      "Ridge Road, Malabar Hill"
    ]
  },
  Hassan: {
    name: "Hassan",
    fullName: "Hassan (Karnataka)",
    state: "Karnataka",
    district: "Hassan",
    wards: [
      "Ward 12 - Arasikere Road",
      "Hassan Rural Block",
      "Ward 5 - Channapatna Layout"
    ],
    lat: 13.0072,
    lng: 76.1026,
    neighborhoods: [
      "Arasikere Road",
      "Channapatna Layout",
      "Hassan Rural"
    ]
  },
  Hosur: {
    name: "Hosur",
    fullName: "Hosur (Tamil Nadu)",
    state: "Tamil Nadu",
    district: "Krishnagiri",
    wards: [
      "Ward 4 - Begur",
      "Hosur Outer Block",
      "Ward 15 - SIPCOT Phase II"
    ],
    lat: 12.7409,
    lng: 77.8253,
    neighborhoods: [
      "SIPCOT Industrial Area",
      "Begur Layout",
      "Hosur Outer"
    ]
  },
  Meerut: {
    name: "Meerut",
    fullName: "Meerut (Uttar Pradesh)",
    state: "Uttar Pradesh",
    district: "Meerut",
    wards: [
      "Ward 18 - Shatabdi Nagar",
      "Meerut Cantt",
      "Ward 22 - Shastri Nagar"
    ],
    lat: 28.9845,
    lng: 77.7064,
    neighborhoods: [
      "Shatabdi Nagar",
      "Meerut Cantt Area",
      "Shastri Nagar"
    ]
  },
  Hapur: {
    name: "Hapur",
    fullName: "Hapur (Uttar Pradesh)",
    state: "Uttar Pradesh",
    district: "Hapur",
    wards: [
      "Pilkhuwa Rural Block",
      "Hapur Central Ward",
      "Ward 10 - Babugarh"
    ],
    lat: 28.7306,
    lng: 77.7759,
    neighborhoods: [
      "Pilkhuwa Road",
      "Babugarh Village Area",
      "Hapur Mandi"
    ]
  },
  Tumakuru: {
    name: "Tumakuru",
    fullName: "Tumakuru (Karnataka)",
    state: "Karnataka",
    district: "Tumakuru",
    wards: [
      "Siddaganga Ward",
      "Tumakuru Outer",
      "Ward 8 - Kyathsandra"
    ],
    lat: 13.3379,
    lng: 77.1173,
    neighborhoods: [
      "Siddaganga College Road",
      "Kyathsandra Block",
      "Tumakuru Bypass"
    ]
  },
  Salem: {
    name: "Salem",
    fullName: "Salem (Tamil Nadu)",
    state: "Tamil Nadu",
    district: "Salem",
    wards: [
      "Suramangalam Ward",
      "Salem South",
      "Ward 33 - Hasthampatti"
    ],
    lat: 11.6643,
    lng: 78.1460,
    neighborhoods: [
      "Suramangalam High Road",
      "Hasthampatti Area",
      "Salem South Village"
    ]
  },
  Alappuzha: {
    name: "Alappuzha",
    fullName: "Alappuzha (Kerala)",
    state: "Kerala",
    district: "Alappuzha",
    wards: [
      "Kuttanad Rural",
      "Ward 3 - Punnamada",
      "Ward 11 - Mullakkal"
    ],
    lat: 9.4981,
    lng: 76.3388,
    neighborhoods: [
      "Kuttanad Backwater Region",
      "Punnamada Lake Area",
      "Mullakkal Market Road"
    ]
  }
};

/**
 * Reverse geocode latitude and longitude to the nearest major Indian city configuration.
 */
export function reverseGeocode(lat: number, lng: number): CityInfo {
  let nearestCity = CITIES_CONFIG.Bengaluru;
  let minDistance = Infinity;

  for (const city of Object.values(CITIES_CONFIG)) {
    const distance = Math.sqrt(Math.pow(lat - city.lat, 2) + Math.pow(lng - city.lng, 2));
    if (distance < minDistance) {
      minDistance = distance;
      nearestCity = city;
    }
  }

  return nearestCity;
}

/**
 * Helper to dynamically map/localize general reports to a target city.
 * This guarantees a rich, localized user experience even for existing complaints!
 */
export function localizeReportToCity(report: any, targetCityName: string): any {
  const cityConfig = CITIES_CONFIG[targetCityName] || CITIES_CONFIG.Bengaluru;
  
  // Deterministic neighborhood/ward index based on report ID character code
  const index = report.id ? report.id.charCodeAt(report.id.length - 1) % cityConfig.wards.length : 0;
  const targetWard = cityConfig.wards[index];
  const targetNeighborhood = cityConfig.neighborhoods[index];
  
  // Construct a localized address
  const stateCodeMap: Record<string, string> = {
    "Bengaluru": "Karnataka 560025",
    "Chennai": "Tamil Nadu 600004",
    "Kochi": "Kerala 682001",
    "Hyderabad": "Telangana 500033",
    "Mumbai": "Maharashtra 400001"
  };
  const postalCode = stateCodeMap[cityConfig.name] || "560025";
  const localizedAddress = `${targetNeighborhood}, ${targetWard.split(" - ")[1] || targetWard}, ${cityConfig.name}, ${postalCode}`;

  // Slightly shift coordinates around city center
  const offsetLat = (index - 2) * 0.0031;
  const offsetLng = (index - 2) * 0.0029;

  // Localize titles to match neighborhoods
  let title = report.title;
  if (title.toLowerCase().includes("residency road")) {
    title = title.replace(/Residency Road/gi, targetNeighborhood.split(",")[0]);
  } else if (title.toLowerCase().includes("metro station")) {
    title = title.replace(/Metro Station/gi, `${targetWard.split(" - ")[1] || "Central"} Transit Station`);
  } else if (title.toLowerCase().includes("richmond town")) {
    title = title.replace(/Richmond Town/gi, targetWard.split(" - ")[1] || "Central Ward");
  }

  return {
    ...report,
    title,
    location: {
      ...report.location,
      lat: cityConfig.lat + offsetLat,
      lng: cityConfig.lng + offsetLng,
      address: localizedAddress,
      ward: targetWard,
      city: cityConfig.name,
    }
  };
}
