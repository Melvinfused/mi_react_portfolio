import { useEffect, useState, useSyncExternalStore } from 'react';
import './TerminalHint.css';

// Edit navigation hint messages here
const TERMINAL_MESSAGES = {
  desktop: [
    'Hi!',
    'Click a link below to explore.',
    'Click the dot below for home.',
    'Click ▶ below for background music.',
  ],
  mobile: [
    'Hi!',
    'Tap a link below to explore.',
    'Swipe left or right to switch pages.',
    'Tap ▶ below for background music.',
  ],
};

const DESKTOP_MEDIA_QUERY = '(min-width: 1024px) and (hover: hover) and (pointer: fine)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

const TYPE_BASE_MS = 60;
const TYPE_JITTER_MS = 25;
const ERASE_MS = 30;
const PAUSE_AFTER_TYPE_MS = 1800;
const PAUSE_BEFORE_NEXT_MS = 1600;
const INACTIVITY_DELAY_MS = 10000;

function subscribeMedia(query, callback) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mql = window.matchMedia(query);
  if (mql.addEventListener) {
    mql.addEventListener('change', callback);
    return () => mql.removeEventListener('change', callback);
  }
  if (mql.addListener) {
    mql.addListener(callback);
    return () => mql.removeListener(callback);
  }
  return () => {};
}

function getMediaSnapshot(query, fallback = false) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return fallback;
  }
  return window.matchMedia(query).matches;
}

const TerminalHint = () => {
  const isDesktop = useSyncExternalStore(
    (cb) => subscribeMedia(DESKTOP_MEDIA_QUERY, cb),
    () => getMediaSnapshot(DESKTOP_MEDIA_QUERY, false),
    () => false
  );

  const prefersReducedMotion = useSyncExternalStore(
    (cb) => subscribeMedia(REDUCED_MOTION_QUERY, cb),
    () => getMediaSnapshot(REDUCED_MOTION_QUERY, false),
    () => false
  );

  const messages = isDesktop ? TERMINAL_MESSAGES.desktop : TERMINAL_MESSAGES.mobile;

  const [isVisible, setIsVisible] = useState(false);
  const [msgIndex, setMsgIndex] = useState(0);
  const [charCount, setCharCount] = useState(0);
  const [phase, setPhase] = useState('typing'); // 'typing' | 'pauseAfterType' | 'erasing' | 'pauseBeforeNext'

  // Show only after 10 seconds of user inactivity; reset on activity or visibility change
  useEffect(() => {
    let idleTimer = null;

    const resetIdleTimer = () => {
      if (idleTimer !== null) clearTimeout(idleTimer);
      setIsVisible(false);
      setMsgIndex(0);
      setCharCount(0);
      setPhase('typing');

      if (!document.hidden) {
        idleTimer = setTimeout(() => {
          setIsVisible(true);
        }, INACTIVITY_DELAY_MS);
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (idleTimer !== null) {
          clearTimeout(idleTimer);
          idleTimer = null;
        }
      } else {
        resetIdleTimer();
      }
    };

    const activityEvents = ['mousemove', 'pointerdown', 'touchstart', 'keydown', 'wheel'];
    activityEvents.forEach((evt) => window.addEventListener(evt, resetIdleTimer, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibility);

    resetIdleTimer();

    return () => {
      if (idleTimer !== null) clearTimeout(idleTimer);
      activityEvents.forEach((evt) => window.removeEventListener(evt, resetIdleTimer));
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Reset animation cleanly when switching between desktop and mobile message sets
  useEffect(() => {
    setMsgIndex(0);
    setCharCount(0);
    setPhase('typing');
  }, [isDesktop]);

  useEffect(() => {
    if (!isVisible || prefersReducedMotion) return undefined;

    let timerId = null;
    let isDisposed = false;

    const scheduleNext = () => {
      if (isDisposed || document.hidden) return;

      const currentMsg = messages[msgIndex] || '';

      if (phase === 'typing') {
        if (charCount < currentMsg.length) {
          const delay = TYPE_BASE_MS + Math.round((Math.random() - 0.5) * TYPE_JITTER_MS);
          timerId = setTimeout(() => {
            setCharCount((c) => c + 1);
          }, delay);
        } else {
          timerId = setTimeout(() => {
            setPhase('erasing');
          }, PAUSE_AFTER_TYPE_MS);
        }
      } else if (phase === 'erasing') {
        if (charCount > 0) {
          timerId = setTimeout(() => {
            setCharCount((c) => c - 1);
          }, ERASE_MS);
        } else {
          timerId = setTimeout(() => {
            setMsgIndex((idx) => (idx + 1) % messages.length);
            setPhase('typing');
          }, PAUSE_BEFORE_NEXT_MS);
        }
      }
    };

    scheduleNext();

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (timerId !== null) {
          clearTimeout(timerId);
          timerId = null;
        }
      } else {
        scheduleNext();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isDisposed = true;
      if (timerId !== null) clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isVisible, prefersReducedMotion, messages, msgIndex, charCount, phase]);

  if (!isVisible) {
    return null;
  }

  const currentMsg = messages[msgIndex] || '';
  const visibleText = currentMsg.slice(0, charCount);
  const isIdle =
    (phase === 'typing' && charCount >= currentMsg.length) ||
    (phase === 'erasing' && charCount === 0);

  if (prefersReducedMotion) {
    return (
      <div className="terminal-hint-static">
        {messages.map((msg, i) => (
          <div key={i} className="terminal-hint-static-line">
            <span className="terminal-hint-prompt" aria-hidden="true">&gt;</span>
            <span>{msg}</span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <>
      <span className="sr-only">{messages.join(' ')}</span>
      <div className="terminal-hint" aria-hidden="true">
        <span className="terminal-hint-prompt">&gt;</span>
        <span className="terminal-hint-text">{visibleText}</span>
        <span className={`terminal-hint-cursor${isIdle ? ' is-blinking' : ''}`} />
      </div>
    </>
  );
};

export default TerminalHint;
