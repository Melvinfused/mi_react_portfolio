import { useSyncExternalStore } from 'react';
import AsciiPlasmaBg from './AsciiPlasmaBg.jsx';
import Bg from './bg.jsx';

const DESKTOP_MEDIA_QUERY = '(min-width: 1024px) and (hover: hover) and (pointer: fine)';

const subscribe = (onStoreChange) => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mql = window.matchMedia(DESKTOP_MEDIA_QUERY);
  if (mql.addEventListener) {
    mql.addEventListener('change', onStoreChange);
    return () => mql.removeEventListener('change', onStoreChange);
  }
  if (mql.addListener) {
    mql.addListener(onStoreChange);
    return () => mql.removeListener(onStoreChange);
  }
  return () => {};
};

const getSnapshot = () => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
};

const getServerSnapshot = () => false;

const BackgroundSwitcher = () => {
  const isDesktop = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return isDesktop ? <AsciiPlasmaBg /> : <Bg />;
};

export default BackgroundSwitcher;
