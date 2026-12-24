import {
  CommonActions,
  StackActions,
  createNavigationContainerRef,
} from '@react-navigation/native';
import type { RootStackParamList } from '../types/navigation';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

let queuedNavigation: (() => void) | null = null;

/** Runs a navigation that was requested before the navigator was ready (cold start from a call). */
export function flushQueuedNavigation() {
  const run = queuedNavigation;
  queuedNavigation = null;
  run?.();
}

export function navigateTo<RouteName extends keyof RootStackParamList>(
  name: RouteName,
  params?: RootStackParamList[RouteName],
) {
  if (!navigationRef.isReady()) {
    queuedNavigation = () => navigateTo(name, params);
    return;
  }
  navigationRef.dispatch(
    CommonActions.navigate({
      name,
      params,
    }),
  );
}

export function replaceTo<RouteName extends keyof RootStackParamList>(
  name: RouteName,
  params?: RootStackParamList[RouteName],
) {
  if (!navigationRef.isReady()) {
    queuedNavigation = () => replaceTo(name, params);
    return;
  }
  const current = navigationRef.getCurrentRoute()?.name;
  if (current === 'IncomingCall') {
    navigationRef.dispatch(StackActions.replace(name, params));
    return;
  }
  navigationRef.dispatch(
    CommonActions.navigate({
      name,
      params,
    }),
  );
}
