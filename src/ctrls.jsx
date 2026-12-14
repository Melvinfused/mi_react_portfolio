import { useEffect, useState, useSyncExternalStore } from "react";
import Certs from "./cert.jsx";
import Projkts from "./projects.jsx";
import { motion } from "framer-motion";
import { BrowserRouter as Router, Routes, Route, Link, useLocation, useNavigate } from "react-router-dom";
import { useSwipeable } from "react-swipeable";
import "./ctrls.css";
import Bio from "./bio.jsx";
import BgSound from "./bgsound";
import TerminalHint from "./TerminalHint.jsx";
import selectSound from "./assets/Sounds/Select.mp3";
import homeSound from "./assets/Sounds/Home.mp3";
import { duckBgmForUiSound } from "./audioPulse.js";

const playClickSound = () => {
  duckBgmForUiSound();
  const audio = new Audio(selectSound);
  audio.play().catch(() => {});
};

const playHomeSound = () => {
  duckBgmForUiSound();
  const audio = new Audio(homeSound);
  audio.play().catch(() => {});
};


const useScramble = (text, speed = 40, delay = 100, intervalTime = 10000) => {
  const [display, setDisplay] = useState(text);

  useEffect(() => {
    let scrambleInterval;
    const scrambleText = () => {
      let i = 0;
      const chars = "A B C D E F G H I J K L M N O P Q R S T U V W X Y Z a b c d e f g h i j k l m n o p q r s t u v w x y z + - × ÷ = ≠ < > ≤ ≥ % √ ∞ ± ∑ ∏ $ € £ ¥ ₹ @ # & * _ ~ ^ | \\ / ( ) [ ] { } . , ; : ? ! … ' 0 1 2 3 4 5 6 7 8 9";

      const interval = setInterval(() => {
        if (i <= text.length) {
          const scrambled = text
            .split("")
            .map((char, idx) =>
              idx < i ? char : chars[Math.floor(Math.random() * chars.length)]
            )
            .join("");
          setDisplay(scrambled);
          i++;
        } else {
          clearInterval(interval);
        }
      }, speed);
    };

    const startScrambling = () => {
      setTimeout(scrambleText, delay);
    };

    startScrambling();
    scrambleInterval = setInterval(startScrambling, intervalTime);

    return () => clearInterval(scrambleInterval);
  }, [text, speed, delay, intervalTime]);

  return display;
};


const AboutMe = () => (
  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2, ease: "easeOut" }}>
    <Bio />
  </motion.div>
);

const Certifications = () => (
  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2, ease: "easeOut" }}>
    <Certs />
  </motion.div>
);

const Projects = () => (
  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2, ease: "easeOut" }}>
    <Projkts />
  </motion.div>
);

const DESKTOP_MEDIA_QUERY = "(min-width: 1024px) and (hover: hover) and (pointer: fine)";

const subscribeDesktop = (onStoreChange) => {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mql = window.matchMedia(DESKTOP_MEDIA_QUERY);
  if (mql.addEventListener) {
    mql.addEventListener("change", onStoreChange);
    return () => mql.removeEventListener("change", onStoreChange);
  }
  if (mql.addListener) {
    mql.addListener(onStoreChange);
    return () => mql.removeListener(onStoreChange);
  }
  return () => {};
};

const getDesktopSnapshot = () => {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
};

const isTouchCapable = () => {
  if (typeof window === "undefined") return false;
  return (
    "ontouchstart" in window ||
    navigator.maxTouchPoints > 0 ||
    Boolean(window.matchMedia?.("(pointer: coarse)").matches)
  );
};

const shouldIgnoreSwipe = (eventData, isDesktop) => {
  if (isDesktop || !isTouchCapable()) return true;
  const ev = eventData?.event;
  if (!ev) return true;

  if (ev.pointerType && ev.pointerType !== "touch") return true;
  if (!ev.pointerType && ev.type && !ev.type.startsWith("touch")) return true;

  let el = ev.target instanceof Element ? ev.target : null;
  while (el && el !== ev.currentTarget) {
    if (el.classList?.contains("heatmap-container") || el.classList?.contains("badges-slider")) {
      return true;
    }
    if (el.scrollWidth > el.clientWidth + 1) {
      const overflowX = window.getComputedStyle(el).overflowX;
      if (overflowX === "auto" || overflowX === "scroll") {
        return true;
      }
    }
    el = el.parentElement;
  }
  return false;
};

const CtrlPanelLayout = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const isDesktop = useSyncExternalStore(subscribeDesktop, getDesktopSnapshot, () => false);

  const routes = ["/", "/about-me", "/certifications", "/projects"];
  const currentIndex = routes.indexOf(location.pathname);

  const swipeHandlers = useSwipeable({
    onSwipedLeft: (eventData) => {
      if (shouldIgnoreSwipe(eventData, isDesktop)) return;
      const next = currentIndex + 1;
      if (next < routes.length) {
        routes[next] === "/" ? playHomeSound() : playClickSound(); // play correct sound
        navigate(routes[next]);
      }
    },
    onSwipedRight: (eventData) => {
      if (shouldIgnoreSwipe(eventData, isDesktop)) return;
      const prev = currentIndex - 1;
      if (prev >= 0) {
        routes[prev] === "/" ? playHomeSound() : playClickSound(); // play correct sound
        navigate(routes[prev]);
      }
    },
    trackMouse: false,
    trackTouch: true,
  });




  const scrambledName = useScramble("Melvin Francy", 45, 400);
  const scrambledRole = useScramble("Tech Enthusiast | Linux", 30, 500);

  return (
    <div className="container" {...(isDesktop ? {} : swipeHandlers)}>

      <div className="left-section">
        {location.pathname === "/" && (
          <>
            <h1 className="name fade-in">{scrambledName}</h1>
            <p className="role fade-in">{scrambledRole}</p>
            <TerminalHint />
          </>
        )}

        <nav>
          <ul>
            <li><Link to="/" onClick={playHomeSound} className="dot-link"></Link></li>
            <li>
              <Link to="/about-me" onClick={playClickSound} className={location.pathname === "/about-me" ? "active-link" : ""}>
                <span>Bio</span>
              </Link>
            </li>
            <li className="nav-separator">/</li>
            <li>
              <Link to="/certifications" onClick={playClickSound} className={location.pathname === "/certifications" ? "active-link" : ""}>
                <span>Certifications</span>
              </Link>
            </li>
            <li className="nav-separator">/</li>
            <li>
              <Link to="/projects" onClick={playClickSound} className={location.pathname === "/projects" ? "active-link" : ""}>
                <span>Projects</span>
              </Link>
            </li>
            <li>
              <BgSound /> {/* ✅ Now aligned as a nav item */}
            </li>
          </ul>
        </nav>
      </div>

      <div className="content-area">
        <Routes>
          <Route path="/" element={<div />} />
          <Route path="/about-me" element={<AboutMe />} />
          <Route path="/certifications" element={<Certifications />} />
          <Route path="/projects" element={<Projects />} />
        </Routes>
      </div>
    </div>
  );
};

const CtrlPanel = () => (
  <Router>
    <CtrlPanelLayout />
  </Router>
);

export default CtrlPanel;
