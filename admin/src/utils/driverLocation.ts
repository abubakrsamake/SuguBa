export type DriverLocationLike = {
  driverLastLatitude?: number | null;
  driverLastLongitude?: number | null;
  driverLocationUpdatedAt?: string | null;
};

export const DRIVER_LOCATION_FRESH_MS = 5 * 60 * 1000;

// Enveloppe géographique indicative du Mali : évite qu'un GPS de simulateur
// positionné par défaut à l'étranger déplace toute la carte de la flotte.
export const MALI_BOUNDS = {
  minLatitude: 10.1,
  maxLatitude: 25.1,
  minLongitude: -12.5,
  maxLongitude: 4.3,
} as const;

export function isWithinMali(location: DriverLocationLike): boolean {
  const latitude = location.driverLastLatitude;
  const longitude = location.driverLastLongitude;
  return (
    latitude != null &&
    longitude != null &&
    latitude >= MALI_BOUNDS.minLatitude &&
    latitude <= MALI_BOUNDS.maxLatitude &&
    longitude >= MALI_BOUNDS.minLongitude &&
    longitude <= MALI_BOUNDS.maxLongitude
  );
}

export function isFreshPosition(location: DriverLocationLike, now: number = Date.now()): boolean {
  if (
    location.driverLastLatitude == null ||
    location.driverLastLongitude == null ||
    !location.driverLocationUpdatedAt
  ) {
    return false;
  }
  const timestamp = new Date(location.driverLocationUpdatedAt).getTime();
  const age = now - timestamp;
  return Number.isFinite(timestamp) && age >= -60_000 && age <= DRIVER_LOCATION_FRESH_MS;
}

export function isFreshMaliPosition(location: DriverLocationLike, now: number = Date.now()): boolean {
  return isWithinMali(location) && isFreshPosition(location, now);
}

export function formatLocationAge(value: string | null | undefined): string {
  if (!value) return 'Aucune position';
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return 'Date inconnue';
  const age = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000));
  return age < 1 ? 'À l’instant' : `Il y a ${age} min`;
}

export function coordinatesMapUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps?q=${latitude},${longitude}`;
}
