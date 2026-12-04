/**
 * Charges lues dans le navigateur (batterie, Bluetooth) ou saisies, gardées
 * sur l'appareil. Le domaine ne reçoit que des nombres déjà mesurés.
 */
export const CHARGE_STORAGE_KEY = 'namib121.charge';
export const GEAR_STORAGE_KEY = 'namib121.gear';

export interface StoredGear {
  readonly label: string;
  readonly percent: number;
}

/** Service et caractéristique standard Bluetooth SIG. */
export const BATTERY_SERVICE = 'battery_service';
export const BATTERY_LEVEL = 'battery_level';

export function readStoredCharge(storage: Pick<Storage, 'getItem'> | undefined): number | null {
  if (!storage) return null;
  const raw = storage.getItem(CHARGE_STORAGE_KEY);
  if (raw === null || !/^\d{1,3}$/.test(raw)) return null;
  const value = Number(raw);
  return value <= 100 ? value : null;
}

export function storeCharge(storage: Pick<Storage, 'setItem'>, percent: number): void {
  storage.setItem(CHARGE_STORAGE_KEY, String(percent));
}

const GEAR_LABEL = /^[\p{L}\p{N} .'-]{1,40}$/u;

function storedGear(value: unknown): StoredGear | null {
  if (typeof value !== 'object' || value === null) return null;
  const label = 'label' in value && typeof value.label === 'string' ? value.label : '';
  const percent = 'percent' in value && typeof value.percent === 'number' ? value.percent : Number.NaN;
  if (!GEAR_LABEL.test(label) || !Number.isInteger(percent) || percent < 0 || percent > 100) return null;
  return { label, percent };
}

/** Équipements déjà notés sur cet appareil. Une valeur illisible donne une liste vide. */
export function readGear(storage: Pick<Storage, 'getItem'> | undefined): StoredGear[] {
  if (!storage) return [];
  const raw = storage.getItem(GEAR_STORAGE_KEY);
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      const gear = storedGear(item);
      return gear === null ? [] : [gear];
    });
  } catch {
    return [];
  }
}

export function storeGear(storage: Pick<Storage, 'setItem'>, gear: readonly StoredGear[]): void {
  storage.setItem(GEAR_STORAGE_KEY, JSON.stringify(gear.slice(-8)));
}

export async function batteryPercent(getBattery: () => Promise<{ level: number }>): Promise<number | null> {
  try {
    const battery = await getBattery();
    const percent = Math.round(battery.level * 100);
    return percent >= 0 && percent <= 100 ? percent : null;
  } catch {
    return null;
  }
}

interface BatteryDevice {
  gatt?: {
    connect(): Promise<{
      getPrimaryService(id: string): Promise<{
        getCharacteristic(id: string): Promise<{ readValue(): Promise<DataView> }>;
      }>;
    }>;
  };
}

export interface BluetoothPort {
  requestDevice(options: { acceptAllDevices: boolean; optionalServices: string[] }): Promise<BatteryDevice>;
}

/** `null` quand le navigateur n'expose pas Web Bluetooth : le bouton reste caché. */
export function bluetoothPort(nav: object): BluetoothPort | null {
  if (!('bluetooth' in nav)) return null;
  const port = nav.bluetooth;
  if (typeof port !== 'object' || port === null || !('requestDevice' in port) || typeof port.requestDevice !== 'function') return null;
  return port as BluetoothPort;
}

/** Demande un appareil puis lit son service batterie. `null` si l'utilisateur refuse ou si l'appareil se tait. */
export async function pairBattery(port: BluetoothPort): Promise<number | null> {
  try {
    const device = await port.requestDevice({ acceptAllDevices: true, optionalServices: [BATTERY_SERVICE] });
    return await readBluetoothCharge(device);
  } catch {
    return null;
  }
}

/** Lit le niveau d'une montre qui expose le service batterie. `null` si elle ne répond pas. */
export async function readBluetoothCharge(device: BatteryDevice): Promise<number | null> {
  try {
    const server = await device.gatt?.connect();
    if (!server) return null;
    const service = await server.getPrimaryService(BATTERY_SERVICE);
    const characteristic = await service.getCharacteristic(BATTERY_LEVEL);
    const percent = (await characteristic.readValue()).getUint8(0);
    return percent <= 100 ? percent : null;
  } catch {
    return null;
  }
}

export const PACK_STORAGE_KEY = 'namib121.sac';

/** Cases du sac cochées ou décochées à la main, gardées sur l'appareil ; une liste illisible est ignorée. */
export function readPackChecks<T extends string>(storage: Pick<Storage, 'getItem'> | undefined, ids: readonly T[]): Map<T, boolean> {
  const checks = new Map<T, boolean>();
  const raw = storage?.getItem(PACK_STORAGE_KEY) ?? null;
  if (raw === null) return checks;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return checks;
  }
  if (typeof parsed !== 'object' || parsed === null) return checks;
  for (const id of ids) {
    const value: unknown = (parsed as Record<string, unknown>)[id];
    if (typeof value === 'boolean') checks.set(id, value);
  }
  return checks;
}

export function storePackChecks(storage: Pick<Storage, 'setItem'>, checks: ReadonlyMap<string, boolean>): void {
  storage.setItem(PACK_STORAGE_KEY, JSON.stringify(Object.fromEntries(checks)));
}
