export const portals = {
  bmc: {
    name: "BMC Solid Waste Management",
    department: "Solid Waste Management",
    site: "Street",
    contact: "https://marg.mcgm.gov.in/MARG/welcomePage.html",
    help: "Municipal road, bin or public space. Confirm BMC maintains the location. Choose Citizen → New Grievance. Use complaint ID lookup for follow-up. Alternative: 1916.",
  },
  rail: {
    name: "Indian Railways · RailMadad",
    department: "Station cleanliness",
    site: "Station",
    contact:
      "https://railmadad.indianrailways.gov.in/madad/final/ComplaintOnStation.jsp",
    help: "Station premises only. Confirm the station, platform and date. Select station cleanliness if available. Check the description before proceeding. Attachments up to 5 MB.",
  },
  state: {
    name: "Aaple Sarkar · Maharashtra",
    department: "State grievance routing",
    site: "State asset",
    contact: "https://grievances.maharashtra.gov.in/en",
    help: "Use only for an eligible state asset. Confirm the listed department and jurisdiction in Aaple Sarkar. Track using the original filing account. Do not refile an active BMC complaint.",
  },
} as const;
export type Route = keyof typeof portals;
export const routes = Object.keys(portals) as Route[];
export type Dispatch = {
  id: string;
  actor: string;
  incident_id: string;
  route: Route;
  site: string;
  office: string;
  office_id: string;
  revision: number;
  phase: "Filed" | "Reserved" | "Failed" | "Uncertain";
  reference: string | null;
  created_at: string;
  changed_at: string;
  checked_at: string | null;
  reason: string;
};
export function receiptOK(v: string) {
  return /^(?=.*[0-9])[A-Za-z0-9][A-Za-z0-9_/-]{3,59}$/.test(v.trim());
}
export function packet(
  i: {
    id: string;
    area: string;
    category: string;
    latitude: number;
    longitude: number;
  },
  route: Route,
  practice: boolean,
) {
  const code = "CS-" + i.id.slice(0, 8).toUpperCase(),
    ward = i.area.split("Ward ")[1] || "",
    area = i.area.split(" · Ward")[0];
  const lat = i.latitude.toFixed(6),
    lng = i.longitude.toFixed(6);
  const request: Record<string, string> = {
    "Garbage dumping": "Remove dumped garbage and inspect for repeat dumping.",
    "Overflowing bin": "Empty the bin and clean the surrounding pavement.",
    "Construction debris":
      "Arrange safe removal of dumped construction debris.",
    "Plastic waste": "Collect and segregate the plastic waste.",
  };
  const description = [
    practice ? "PRACTICE ONLY DO NOT FILE" : "",
    "Please inspect this " +
      (route === "rail"
        ? "station cleanliness issue"
        : route === "state"
          ? "state asset"
          : "municipal site") +
      ".",
    i.category + ".",
    area + " Mumbai.",
    ward ? "Ward " + ward + "." : "",
    "Incident coordinates " + lat + " " + lng + ".",
    request[i.category] || "Please arrange waste removal.",
    "Please confirm action taken.",
    code,
  ]
    .filter(Boolean)
    .join(" ");
  return {
    version: 1,
    route,
    practice,
    fields: {
      description:
        route === "rail"
          ? description.replace(/[^a-zA-Z0-9. -]/g, " ")
          : description,
      area,
      ward,
      latitude: lat,
      longitude: lng,
      category: i.category,
    },
  };
}
