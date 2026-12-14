import { useEffect, useState } from 'react';

const SCRAMBLE_CHARS =
  "A B C D E F G H I J K L M N O P Q R S T U V W X Y Z a b c d e f g h i j k l m n o p q r s t u v w x y z + - × ÷ = ≠ < > ≤ ≥ % √ ∞ ± ∑ ∏ $ € £ ¥ ₹ @ # & * _ ~ ^ | \\ / ( ) [ ] { } . , ; : ? ! … ' 0 1 2 3 4 5 6 7 8 9";

/**
 * Text scramble hook with proper timer cleanup and visibility pause.
 */
export function useScramble(text, speed = 40, delay = 100, intervalTime = 0) {
  const [display, setDisplay] = useState(intervalTime > 0 ? text : '');

  useEffect(() => {
    let delayTimer = null;
    let stepInterval = null;
    let loopInterval = null;
    let isDisposed = false;

    const runScramble = () => {
      if (isDisposed || document.hidden) return;
      if (stepInterval !== null) clearInterval(stepInterval);
      let i = 0;

      stepInterval = setInterval(() => {
        if (isDisposed || document.hidden) {
          clearInterval(stepInterval);
          stepInterval = null;
          return;
        }
        if (i <= text.length) {
          const scrambled = text
            .split('')
            .map((char, idx) =>
              idx < i ? char : SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)]
            )
            .join('');
          setDisplay(scrambled);
          i++;
        } else {
          clearInterval(stepInterval);
          stepInterval = null;
        }
      }, speed);
    };

    const scheduleStart = () => {
      if (delayTimer !== null) clearTimeout(delayTimer);
      delayTimer = setTimeout(runScramble, delay);
    };

    scheduleStart();
    if (intervalTime > 0) {
      loopInterval = setInterval(scheduleStart, intervalTime);
    }

    return () => {
      isDisposed = true;
      if (delayTimer !== null) clearTimeout(delayTimer);
      if (stepInterval !== null) clearInterval(stepInterval);
      if (loopInterval !== null) clearInterval(loopInterval);
    };
  }, [text, speed, delay, intervalTime]);

  return display;
}

// eslint-disable-next-line react/prop-types
export const ScrambleText = ({ children, speed = 40, delay = 100, intervalTime = 0 }) => {
  const scrambled = useScramble(children, speed, delay, intervalTime);
  return <>{scrambled}</>;
};
