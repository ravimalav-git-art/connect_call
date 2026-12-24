import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, NativeModules, PermissionsAndroid, Platform } from 'react-native';
import { pipBounds, snapPip } from '../src/utils/pip';

const FINE = 'android.permission.ACCESS_FINE_LOCATION';

function setup(result: string, gpsOn: boolean, asked: string | null = null) {
  jest.restoreAllMocks();
  Platform.OS = 'android';
  (AsyncStorage.getItem as jest.Mock).mockResolvedValue(asked);
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(false);
  const request = jest
    .spyOn(PermissionsAndroid, 'requestMultiple')
    .mockResolvedValue({ [FINE]: result } as never);
  NativeModules.LocationModule = { isLocationEnabled: async () => gpsOn };
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  let ask!: () => Promise<void>;
  jest.isolateModules(() => {
    ask = require('../src/services/weatherService').askLocationOnFirstRun;
  });
  return { request, alert, ask };
}

test('asks for location once, even when called twice', async () => {
  const { request, alert, ask } = setup('granted', true);
  await Promise.all([ask(), ask()]);
  expect(request).toHaveBeenCalledTimes(1);
  expect(alert).not.toHaveBeenCalled();
});

test('does not ask again on later starts', async () => {
  const { request, ask } = setup('granted', true, '1');
  await ask();
  expect(request).not.toHaveBeenCalled();
});

test('offers to turn on location when it is allowed but off', async () => {
  const { alert, ask } = setup('granted', false);
  await ask();
  expect(alert).toHaveBeenCalledTimes(1);
});

test('stays quiet when location is refused', async () => {
  const { alert, ask } = setup('denied', false);
  await ask();
  expect(alert).not.toHaveBeenCalled();
});

test('self video snaps to the nearer side and stays on screen', () => {
  const b = pipBounds(400, 800, 30, 24);
  expect(snapPip(60, 300, b)).toEqual({ x: b.minX, y: 300 });
  expect(snapPip(250, 300, b)).toEqual({ x: b.maxX, y: 300 });
  expect(snapPip(-500, -500, b)).toEqual({ x: 16, y: 46 });
  expect(snapPip(900, 5000, b)).toEqual({ x: 272, y: b.maxY });
  expect(b.maxY + 158).toBeLessThan(800 - 110);
});
