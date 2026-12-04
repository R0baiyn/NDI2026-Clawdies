/**
 * Adaptateur très fin de la boussole du téléphone : il traduit seulement les événements
 * d'orientation du navigateur en cap, en degrés depuis le nord (sens horaire).
 * Sur iPhone, la permission se demande pendant un geste de l'utilisateur (`request`).
 */
export interface Compass {
  /** Demande l'accès au capteur ; vrai si le cap peut arriver. */
  request(): Promise<boolean>;
  /** Appelle `onHeading` à chaque nouveau cap ; rend l'arrêt. */
  watch(onHeading: (heading: number) => void): () => void;
}

/** Ce qu'on lit d'un événement d'orientation (Safari ajoute `webkitCompassHeading`). */
export interface OrientationReading {
  readonly alpha: number | null;
  readonly absolute: boolean;
  readonly webkitCompassHeading?: number;
}

/** Cap de l'appareil, corrigé de la rotation de l'écran ; `null` si l'événement n'en donne pas. */
export function headingOf(reading: OrientationReading, screenAngle = 0): number | null {
  let heading: number | null = null;
  if (typeof reading.webkitCompassHeading === 'number') heading = reading.webkitCompassHeading;
  else if (reading.absolute && reading.alpha !== null) heading = 360 - reading.alpha;
  return heading === null ? null : (((heading + screenAngle) % 360) + 360) % 360;
}

interface OrientationEventClass {
  requestPermission?: () => Promise<string>;
}

type OrientationTarget = Pick<Window, 'addEventListener' | 'removeEventListener'> & {
  readonly screen?: { readonly orientation?: { readonly angle: number } };
};

export function compassWith(target: OrientationTarget, OrientationEvent: OrientationEventClass | undefined): Compass {
  return {
    async request() {
      if (!OrientationEvent) return false;
      if (typeof OrientationEvent.requestPermission !== 'function') return true;
      try {
        return (await OrientationEvent.requestPermission()) === 'granted';
      } catch {
        return false;
      }
    },
    watch(onHeading) {
      // Chrome sur Android donne le cap absolu dans un événement à part.
      const type = 'ondeviceorientationabsolute' in target ? 'deviceorientationabsolute' : 'deviceorientation';
      const listener = (event: Event): void => {
        const heading = headingOf(event as unknown as OrientationReading, target.screen?.orientation?.angle ?? 0);
        if (heading !== null) onHeading(heading);
      };
      target.addEventListener(type, listener);
      return () => target.removeEventListener(type, listener);
    },
  };
}

export const browserCompass: Compass = compassWith(
  globalThis,
  (globalThis as { DeviceOrientationEvent?: OrientationEventClass }).DeviceOrientationEvent,
);
