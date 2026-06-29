import { useLocationStore } from "../store/locationStore";
import { getJurisdictionInfo } from "./jurisdictionRouter";

export interface WorkOrderInfo {
  refTag: string;
  team: string;
}

export function getWorkOrderInfo(reportId: string, category: string, ward?: string): WorkOrderInfo {
  // Simple deterministic hash based on report ID to generate consistent ID
  let hash = 0;
  const idStr = reportId || "default";
  for (let i = 0; i < idStr.length; i++) {
    hash = idStr.charCodeAt(i) + ((hash << 5) - hash);
  }
  const orderNum = Math.abs(hash % 90000) + 10000; // 5-digit number
  const refTag = `MCHD-WORK-ORDER #${orderNum}`;

  const locState = useLocationStore.getState();
  const activeCity = locState?.city || "Bengaluru";
  const coords = locState?.coordinates;
  const jur = getJurisdictionInfo(activeCity, coords, category);

  // Contractor/Team mapping
  let team = `${jur.shortName} ${jur.subdivisionLabel} Engineering Team`;
  const cat = (category || "").toLowerCase();
  const divisionLabel = jur.subdivisionLabel;
  const wardName = ward ? ward.replace(/^Ward\s+\d+\s*-\s*/i, "") : `Central ${activeCity}`;

  if (cat === "highway_transit" || jur.shortName === "NHAI") {
    team = "NHAI Highway Maintenance Wing";
  } else if (cat.includes("road") || cat.includes("pothole")) {
    team = `${jur.shortName} Road Infrastructure Division (${wardName} Team)`;
  } else if (cat.includes("garbage")) {
    team = `${jur.shortName} Solid Waste Management Dept (${wardName} Contractor)`;
  } else if (cat.includes("sewage") || cat.includes("drain")) {
    team = `${jur.waterSewageAuthority}`;
  } else if (cat.includes("streetlight") || cat.includes("light")) {
    team = `${jur.shortName} Electrical Division (${divisionLabel} Contractor)`;
  } else if (cat.includes("flood") || cat.includes("water") || cat.includes("clog")) {
    team = `${jur.shortName} Storm Water Drain Division (${divisionLabel} Unit)`;
  } else if (cat.includes("encroach")) {
    team = `${jur.shortName} Town Planning & Clearance Squad`;
  }

  return { refTag, team };
}
