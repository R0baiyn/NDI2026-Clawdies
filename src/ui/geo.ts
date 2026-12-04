/**
 * Adaptateur très fin de la géolocalisation du navigateur (D-035) : il traduit seulement
 * `navigator.geolocation` en relevés et en messages. La position reste sur l'appareil.
 */
export interface Fix {
  readonly lat: number;
  readonly lon: number;
  /** Rayon d'incertitude, en mètres. */
  readonly accuracy: number;
  /** Cap en degrés depuis le nord, ou `null` à l'arrêt. */
  readonly heading: number | null;
}

/** Suit la position : appelle `onFix` à chaque relevé, `onError` avec un message ; rend l'arrêt. */
export type GeoWatch = (onFix: (fix: Fix) => void, onError: (message: string) => void) => () => void;

export const GEO_UNAVAILABLE = 'Ce navigateur ne donne pas la position.';

/** Messages des codes d'erreur de l'API (1 refus, 2 introuvable, 3 délai). */
export const GEO_ERRORS: Readonly<Record<number, string>> = {
  1: 'Position refusée : autorisez-la dans le navigateur pour vous voir sur la carte.',
  2: 'Position introuvable pour l’instant.',
  3: 'Le GPS ne répond pas : réessayez à découvert.',
};

export function watchWith(geolocation: Geolocation | undefined): GeoWatch {
  return (onFix, onError) => {
    if (!geolocation) {
      onError(GEO_UNAVAILABLE);
      return () => undefined;
    }
    const id = geolocation.watchPosition(
      ({ coords }) =>
        onFix({ lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy, heading: coords.heading ?? null }),
      (error) => onError(GEO_ERRORS[error.code] ?? GEO_ERRORS[2] ?? ''),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20_000 },
    );
    return () => geolocation.clearWatch(id);
  };
}

export const browserGeo: GeoWatch = (onFix, onError) => watchWith(globalThis.navigator?.geolocation)(onFix, onError);
