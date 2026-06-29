import { Report, IssueCategory } from "../types";

/**
 * Calculates the distance between two geographical points using the Haversine formula.
 */
export function getDistanceInMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000; // Radius of the Earth in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Finds an unresolved, active report of the same category within the specified radius in meters.
 */
export function findActiveDuplicateWithinRadius(
  category: IssueCategory,
  lat: number,
  lng: number,
  reports: Report[],
  radiusMeters: number = 30
): Report | null {
  for (const report of reports) {
    // Only target active, unresolved reports (exclude 'resolved' and 'closed' statuses)
    if (report.status === "resolved" || report.status === "closed") {
      continue;
    }
    // Match the hazard category
    if (report.category !== category) {
      continue;
    }
    // Check distance in meters
    const distance = getDistanceInMeters(lat, lng, report.location.lat, report.location.lng);
    if (distance <= radiusMeters) {
      return report;
    }
  }
  return null;
}
