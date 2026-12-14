import { useEffect, useRef, useState } from "react";
import bgAudio from "./assets/Sounds/Weightless Focus.mp3";
import { attachBgmAudio, resumeBgmAudioContext, setBgmPlaying } from "./audioPulse.js";

const FADE_DURATION_MS = 1500;
const TRACK_END_FADE_SEC = 1.5;

const BgSound = () => {
  const audioRef = useRef(null);
  const fadeFrameRef = useRef(null);
  const isFadingOutRef = useRef(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioReady, setAudioReady] = useState(false);

  useEffect(() => {
    const audio = new Audio(bgAudio);
    audio.loop = true;
    audioRef.current = audio;

    const handleTimeUpdate = () => {
      if (isFadingOutRef.current || !Number.isFinite(audio.duration) || audio.duration <= TRACK_END_FADE_SEC) {
        return;
      }
      const remaining = audio.duration - audio.currentTime;
      if (remaining <= TRACK_END_FADE_SEC) {
        audio.volume = Math.max(0, Math.min(1, remaining / TRACK_END_FADE_SEC));
      } else if (audio.currentTime < 0.6) {
        audio.volume = Math.max(0, Math.min(1, audio.currentTime / 0.6));
      } else if (audio.volume !== 1) {
        audio.volume = 1;
      }
    };

    const unlockAudio = () => {
      setAudioReady(true);
      document.removeEventListener("click", unlockAudio);
    };

    audio.addEventListener("timeupdate", handleTimeUpdate);
    document.addEventListener("click", unlockAudio);

    return () => {
      if (fadeFrameRef.current !== null) {
        cancelAnimationFrame(fadeFrameRef.current);
      }
      setBgmPlaying(false);
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      document.removeEventListener("click", unlockAudio);
      audio.pause();
      audioRef.current = null;
    };
  }, []);

  const toggleSound = () => {
    const audio = audioRef.current;
    if (!audio || !audioReady) return;

    if (fadeFrameRef.current !== null) {
      cancelAnimationFrame(fadeFrameRef.current);
      fadeFrameRef.current = null;
    }

    if (isPlaying) {
      isFadingOutRef.current = true;
      setIsPlaying(false);
      const startVolume = audio.volume;
      const startTime = performance.now();

      const stepFade = (now) => {
        const progress = Math.min(1, (now - startTime) / FADE_DURATION_MS);
        audio.volume = Math.max(0, startVolume * (1 - progress));
        if (progress < 1) {
          fadeFrameRef.current = requestAnimationFrame(stepFade);
        } else {
          fadeFrameRef.current = null;
          isFadingOutRef.current = false;
          setBgmPlaying(false);
          audio.pause();
          audio.volume = 1;
        }
      };

      fadeFrameRef.current = requestAnimationFrame(stepFade);
    } else {
      isFadingOutRef.current = false;
      audio.volume = 1;
      attachBgmAudio(audio);
      resumeBgmAudioContext();
      audio
        .play()
        .then(() => {
          setBgmPlaying(true);
          setIsPlaying(true);
        })
        .catch((err) => console.warn("Audio play error:", err));
    }
  };

  return (
    <button
      onClick={toggleSound}
      aria-label={isPlaying ? "Pause Background Sound" : "Play Background Sound"}
      className="sound-toggle-nav"
      style={{
        background: "none",
        border: "none",
        cursor: "pointer",
        fontSize: "1.1rem",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        height: "24px",
        width: "24px",
        padding: "0",
        margin: "0",
        lineHeight: "1",
        outline: "none",
        boxShadow: "none"
      }}
      onFocus={(e) => { e.target.style.outline = "none"; }}
    >
      {isPlaying ? "❚❚" : "▶"}
    </button>
  );
};

export default BgSound;
