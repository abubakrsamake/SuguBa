import { useCallback, useState } from 'react';

export type DeliveryZone = 'BAMAKO' | 'MALI_REGION' | 'INTERNATIONAL';

export function useDeliveryData(
  setError: (message: string) => void,
  setNotice: (message: string) => void,
) {
  const [deliveryZone, setDeliveryZone] = useState<DeliveryZone>('BAMAKO');
  const [deliveryRegion, setDeliveryRegion] = useState('');
  const [deliveryCity, setDeliveryCity] = useState('');
  const [deliveryCountry, setDeliveryCountry] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryNeighborhood, setDeliveryNeighborhood] = useState('');
  const [deliveryLatitude, setDeliveryLatitude] = useState<number | null>(null);
  const [deliveryLongitude, setDeliveryLongitude] = useState<number | null>(null);
  const [deliveryNotes, setDeliveryNotes] = useState('');

  const clearLocation = useCallback(() => {
    setDeliveryLatitude(null);
    setDeliveryLongitude(null);
  }, []);

  const useCurrentLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setError('La géolocalisation n’est pas disponible sur cet appareil.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setDeliveryLatitude(coords.latitude);
        setDeliveryLongitude(coords.longitude);
        setNotice('Position GPS ajoutée à la livraison.');
        setError('');
      },
      () => setError('Position GPS non récupérée. Vous pouvez continuer en saisissant uniquement l’adresse.'),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }, [setError, setNotice]);

  const resetDeliveryAddress = useCallback(() => {
    setDeliveryAddress('');
    setDeliveryNeighborhood('');
    setDeliveryLatitude(null);
    setDeliveryLongitude(null);
    setDeliveryNotes('');
  }, []);

  return {
    deliveryZone, setDeliveryZone,
    deliveryRegion, setDeliveryRegion,
    deliveryCity, setDeliveryCity,
    deliveryCountry, setDeliveryCountry,
    deliveryAddress, setDeliveryAddress,
    deliveryNeighborhood, setDeliveryNeighborhood,
    deliveryLatitude, deliveryLongitude,
    deliveryNotes, setDeliveryNotes,
    clearLocation, useCurrentLocation, resetDeliveryAddress,
  };
}
