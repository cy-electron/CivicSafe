import { latLngBounds } from "leaflet";

export const mumbai = latLngBounds([18.88, 72.76], [19.29, 73]);
export const regionalView = {
  maxBounds: latLngBounds([14, 69], [24, 83]),
  maxBoundsViscosity: 1,
  minZoom: 7,
  maxZoom: 19,
  zoomSnap: 0.25,
  bounceAtZoomLimits: false,
  scrollWheelZoom: false,
};
