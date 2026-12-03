/**
 * Scénario de la mission : tout ce que le cockpit affiche est simulé ici
 * (pas de vrais capteurs, PLAN.md « Hors périmètre »). Données seulement,
 * sauf deux courbes calculées sans hasard (prévisions et trace GPS).
 */

export interface GeoPoint {
  readonly lat: number;
  readonly lon: number;
}

export interface HourlyForecast {
  /** Heure locale, de 0 à 23. */
  readonly hour: number;
  /** Température du sol, en °C. */
  readonly groundTemp: number;
  /** Température de l'air, en °C. */
  readonly airTemp: number;
  /** Vent, en km/h. */
  readonly wind: number;
  /** Hygrométrie, en %. */
  readonly humidity: number;
  /** Risque d'orage, en %. */
  readonly stormRisk: number;
}

export interface Physiology {
  /** Pouls au repos, en battements par minute. */
  readonly heartRate: number;
  /** Température corporelle, en °C. */
  readonly bodyTemp: number;
  /** Hydratation, en %. */
  readonly hydration: number;
  /** Fatigue, en %. */
  readonly fatigue: number;
  /** Sommeil de la dernière nuit, en heures. */
  readonly sleepHours: number;
}

export type PackItemId = 'eau' | 'radio' | 'batterie' | 'trousse' | 'foulard' | 'position';

export interface PackItem {
  readonly id: PackItemId;
  readonly label: string;
  /** Niveau dans l'unité donnée ; pour `ok`, 1 = présent, 0 = absent. */
  readonly level: number;
  readonly unit: 'L' | '%' | 'ok';
}

export type TaskProof = 'done' | 'value';

export interface Task {
  /** Identifiant ASCII, utilisé dans les chemins (`/taches/eau/fait`). */
  readonly id: string;
  readonly title: string;
  /** Le geste à faire, en une phrase. */
  readonly gesture: string;
  /** Preuve attendue : simplement fait, ou une valeur relevée. */
  readonly proof: TaskProof;
  /** Unité de la valeur, pour une preuve `value`. */
  readonly unit?: string;
}

export interface CampGauges {
  /** Énergie, eau et abri du camp, en %. */
  readonly energy: number;
  readonly water: number;
  readonly shelter: number;
}

export interface Robot {
  readonly id: 'QrX16' | 'CH2019';
  readonly role: string;
  /** Charge, en %. */
  readonly battery: number;
  readonly status: string;
}

export interface Alert {
  /** Identifiant ASCII, utilisé dans les chemins (`/alertes/orage/acquitter`). */
  readonly id: string;
  readonly title: string;
  readonly source: Robot['id'];
  /** La seule action proposée à l'explorateur. */
  readonly action: string;
}

export interface Mission {
  readonly day: number;
  readonly totalDays: number;
  readonly hq: string;
  readonly camp: { readonly name: string; readonly position: GeoPoint };
  readonly forecast: readonly HourlyForecast[];
  readonly physiology: Physiology;
  readonly pack: readonly PackItem[];
  readonly tasks: readonly Task[];
  readonly gauges: CampGauges;
  readonly robots: readonly Robot[];
  readonly alerts: readonly Alert[];
  readonly gpsTrace: readonly GeoPoint[];
}

const CAMP_POSITION: GeoPoint = { lat: -24.7275, lon: 15.3418 };

/** Écart du midi solaire, entre -1 (minuit) et 1 (14 h, pic de chaleur). */
function heatCycle(hour: number): number {
  return Math.cos(((hour - 14) / 24) * 2 * Math.PI);
}

const round1 = (value: number): number => Math.round(value * 10) / 10;

/**
 * Prévision d'une heure de la journée : sol de 14 à 70 °C, air de 12 à 47 °C
 * (chiffres du sujet), air sec le jour, orage possible en fin d'après-midi.
 */
export function forecastAt(hour: number): HourlyForecast {
  const heat = heatCycle(hour);
  const afternoon = Math.max(0, 1 - Math.abs(hour - 17) / 3);
  return {
    hour,
    groundTemp: round1(42 + 28 * heat),
    airTemp: round1(29.5 + 17.5 * heat),
    wind: round1(14 + 10 * heat + 18 * afternoon),
    humidity: round1(30 - 22 * heat),
    stormRisk: Math.round(5 + 35 * afternoon),
  };
}

const GPS_POINTS = 20;

/** Trace du dernier raid : une boucle d'environ 9 km vers l'est, retour au camp. */
function gpsTrace(): GeoPoint[] {
  return Array.from({ length: GPS_POINTS }, (_, index) => {
    const angle = (index / (GPS_POINTS - 1)) * 2 * Math.PI;
    return {
      lat: round6(CAMP_POSITION.lat + 0.012 * Math.sin(angle)),
      lon: round6(CAMP_POSITION.lon + 0.022 * (1 - Math.cos(angle))),
    };
  });
}

function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

export const MISSION: Mission = {
  day: 47,
  totalDays: 121,
  hq: 'Star Command',
  camp: { name: 'Camp Sossus', position: CAMP_POSITION },
  forecast: Array.from({ length: 24 }, (_, hour) => forecastAt(hour)),
  physiology: { heartRate: 78, bodyTemp: 37.4, hydration: 82, fatigue: 35, sleepHours: 6.5 },
  pack: [
    { id: 'eau', label: 'Eau', level: 6, unit: 'L' },
    { id: 'radio', label: 'Radio', level: 88, unit: '%' },
    { id: 'batterie', label: 'Batterie', level: 64, unit: '%' },
    { id: 'trousse', label: 'Trousse de secours', level: 1, unit: 'ok' },
    { id: 'foulard', label: 'Foulard', level: 0, unit: 'ok' },
    { id: 'position', label: 'Position du camp', level: 1, unit: 'ok' },
  ],
  tasks: [
    { id: 'citerne', title: 'Niveau de la citerne', gesture: 'Lire la jauge de la citerne.', proof: 'value', unit: 'L' },
    { id: 'panneaux', title: 'Panneaux solaires', gesture: 'Dépoussiérer les panneaux.', proof: 'done' },
    { id: 'toile', title: "Toile de l'abri", gesture: 'Retendre les haubans de la toile.', proof: 'done' },
    { id: 'sol', title: 'Relevé du sol', gesture: 'Poser la sonde sur le sable à midi.', proof: 'value', unit: '°C' },
    { id: 'qrx16', title: 'Charge de QrX16', gesture: 'Lire la charge sur le flanc de la mule.', proof: 'value', unit: '%' },
    { id: 'ch2019', title: 'Capteur CH2019', gesture: 'Essuyer les lentilles du capteur.', proof: 'done' },
    { id: 'journal', title: 'Journal du jour', gesture: 'Dicter trois lignes pour le QG.', proof: 'done' },
  ],
  gauges: { energy: 72, water: 58, shelter: 85 },
  robots: [
    { id: 'QrX16', role: 'Robot mule : porte l’eau et le matériel', battery: 78, status: 'Au camp' },
    { id: 'CH2019', role: 'Robot capteur : météo, faune, relief', battery: 91, status: 'En veille' },
  ],
  alerts: [
    { id: 'orage', title: 'Orage en approche', source: 'CH2019', action: "S'abriter" },
    { id: 'serpent', title: 'Serpent près du camp', source: 'CH2019', action: 'Rentrer' },
    { id: 'chaleur', title: 'Chaleur extrême', source: 'CH2019', action: 'Acquitter' },
  ],
  gpsTrace: gpsTrace(),
};

/** Identifiants des tâches, dans l'ordre de la journée. */
export const TASK_IDS: readonly string[] = MISSION.tasks.map((task) => task.id);

/** Identifiants des tâches dont la preuve est une valeur. */
export const VALUE_TASK_IDS: readonly string[] = MISSION.tasks
  .filter((task) => task.proof === 'value')
  .map((task) => task.id);

export const ALERT_IDS: readonly string[] = MISSION.alerts.map((alert) => alert.id);
