// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  batteryPercent,
  bluetoothPort,
  pairBattery,
  readBluetoothCharge,
  readGear,
  readPackChecks,
  readStoredCharge,
  storeCharge,
  storeGear,
  storePackChecks,
  CHARGE_STORAGE_KEY,
  GEAR_STORAGE_KEY,
  PACK_STORAGE_KEY,
} from './power';

describe('charge du téléphone', () => {
  it('relit un pourcentage entier gardé sur l’appareil', () => {
    const stored = new Map<string, string>();
    const storage = {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
    };
    expect(readStoredCharge(storage)).toBeNull();
    storeCharge(storage, 18);
    expect(storage.getItem(CHARGE_STORAGE_KEY)).toBe('18');
    expect(readStoredCharge(storage)).toBe(18);
    stored.set('namib121.charge', '120');
    expect(readStoredCharge(storage)).toBeNull();
  });

  it('lit la batterie du navigateur et encaisse un refus', async () => {
    expect(await batteryPercent(async () => ({ level: 0.42 }))).toBe(42);
    expect(await batteryPercent(async () => Promise.reject(new Error('refus')))).toBeNull();
  });

  it('garde les équipements étiquetés et ignore une liste illisible', () => {
    const stored = new Map<string, string>();
    const storage = {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
    };
    expect(readGear(undefined)).toEqual([]);
    expect(readGear(storage)).toEqual([]);
    storeGear(storage, [
      { label: 'Lampe', percent: 15 },
      { label: 'mauvais', percent: 4 },
    ]);
    stored.set(GEAR_STORAGE_KEY, JSON.stringify([{ label: 'Lampe', percent: 15 }, { label: '', percent: 10 }, { percent: 4 }]));
    expect(readGear(storage)).toEqual([{ label: 'Lampe', percent: 15 }]);
    stored.set(GEAR_STORAGE_KEY, '{');
    expect(readGear(storage)).toEqual([]);
    stored.set(GEAR_STORAGE_KEY, '{"label":"Radio"}');
    expect(readGear(storage)).toEqual([]);
  });

  it('lit le service batterie Bluetooth', async () => {
    const view = new DataView(new Uint8Array([17]).buffer);
    const percent = await readBluetoothCharge({
      gatt: {
        connect: async () => ({
          getPrimaryService: async () => ({
            getCharacteristic: async () => ({ readValue: async () => view }),
          }),
        }),
      },
    });
    expect(percent).toBe(17);
    expect(await readBluetoothCharge({})).toBeNull();
  });

  it('associe un appareil Bluetooth, ou se tait s’il n’y en a pas', async () => {
    expect(bluetoothPort({})).toBeNull();
    expect(bluetoothPort({ bluetooth: null })).toBeNull();
    expect(bluetoothPort({ bluetooth: {} })).toBeNull();
    const view = new DataView(new Uint8Array([9]).buffer);
    const port = {
      requestDevice: async () => ({
        gatt: {
          connect: async () => ({
            getPrimaryService: async () => ({
              getCharacteristic: async () => ({ readValue: async () => view }),
            }),
          }),
        },
      }),
    };
    expect(bluetoothPort({ bluetooth: port })).toBe(port);
    expect(await pairBattery(port)).toBe(9);
    expect(await pairBattery({ requestDevice: async () => Promise.reject(new Error('refus')) })).toBeNull();
  });
});

describe('cases du sac', () => {
  const memory = (initial: string | null) => {
    const stored = new Map<string, string>();
    if (initial !== null) stored.set(PACK_STORAGE_KEY, initial);
    return { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) };
  };

  it('relit les cases gardées et ignore les identifiants inconnus', () => {
    const storage = memory(null);
    expect(readPackChecks(storage, ['foulard', 'eau'])).toEqual(new Map());
    storePackChecks(storage, new Map([['foulard', true], ['inconnu', true]]));
    expect(readPackChecks(storage, ['foulard', 'eau'])).toEqual(new Map([['foulard', true]]));
  });

  it.each(['pas du json', 'null', '{"foulard":"oui"}'])('ignore une liste illisible : %s', (raw) => {
    expect(readPackChecks(memory(raw), ['foulard'])).toEqual(new Map());
  });

  it('se passe de stockage', () => {
    expect(readPackChecks(undefined, ['foulard'])).toEqual(new Map());
  });
});
