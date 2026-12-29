import React from 'react';
import { AppState, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { UpdateProvider } from '../src/context/UpdateContext';
import { fetchAvailableUpdate } from '../src/services/updateService';

jest.mock('../src/context/CallContext', () => ({
  useCall: () => ({ incomingCall: null, activeCall: null }),
}));
jest.mock('../src/services/updateService', () => ({
  getAppInfo: async () => ({ versionCode: 104, versionName: '1.0.4', updateRepo: 'o/r' }),
  fetchAvailableUpdate: jest.fn(),
}));

const MINUTE = 60 * 1000;
const fetchMock = fetchAvailableUpdate as jest.Mock;
const release = (versionCode: number) => ({
  versionCode,
  versionName: `1.0.${versionCode - 100}`,
  apkUrl: '',
  notes: '',
});

let tree: renderer.ReactTestRenderer;
let onAppState: (state: string) => void;

const texts = () => tree.root.findAllByType(Text).map(t => [t.props.children].flat().join(''));
const isOpen = () => texts().includes('Update Available');
const advance = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
const pressLater = () =>
  act(async () => {
    tree.root
      .findAll(
        n => n.props.onPress && n.findAllByType(Text).some(t => t.props.children === 'Later'),
      )
      .pop()!
      .props.onPress();
  });

beforeEach(async () => {
  jest.useFakeTimers();
  AppState.currentState = 'active';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    onAppState = listener as (state: string) => void;
    return { remove: jest.fn() } as any;
  });
  fetchMock.mockReset().mockResolvedValue(null);
  await act(async () => {
    tree = renderer.create(
      <UpdateProvider>
        <Text>App</Text>
      </UpdateProvider>,
    );
  });
  // The first render compiles React Native when the Jest cache is empty
}, 60_000);

afterEach(async () => {
  await act(async () => tree.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('shows Update Now option immediately when an update exists at open', async () => {
  fetchMock.mockResolvedValueOnce(release(105));
  let launchTree!: renderer.ReactTestRenderer;
  await act(async () => {
    launchTree = renderer.create(
      <UpdateProvider>
        <Text>App</Text>
      </UpdateProvider>,
    );
  });
  const launchTexts = launchTree.root
    .findAllByType(Text)
    .map(t => [t.props.children].flat().join(''));
  expect(launchTexts).toContain('Update Available');
  expect(launchTexts).toContain('Update Now');
  await act(async () => launchTree.unmount());
});

test('shows a release published while the app is open', async () => {
  expect(isOpen()).toBe(false);
  fetchMock.mockResolvedValue(release(105));
  await advance(5 * MINUTE);
  expect(isOpen()).toBe(true);
});

test('checks on returning to the app, but not on quick switching', async () => {
  fetchMock.mockResolvedValue(release(105));
  await act(async () => onAppState('active'));
  expect(isOpen()).toBe(false);
  await advance(2 * MINUTE);
  await act(async () => onAppState('active'));
  expect(isOpen()).toBe(true);
});

test('Later hides that version for an hour, but not a newer one', async () => {
  fetchMock.mockResolvedValue(release(105));
  await advance(5 * MINUTE);
  await pressLater();
  await advance(30 * MINUTE);
  expect(isOpen()).toBe(false);
  await advance(35 * MINUTE);
  expect(isOpen()).toBe(true);

  await pressLater();
  fetchMock.mockResolvedValue(release(106));
  await advance(5 * MINUTE);
  expect(isOpen()).toBe(true);
});
