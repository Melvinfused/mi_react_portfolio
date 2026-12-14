import { useEffect, useState } from "react";
import "./cert.css";
import portfolioData from "./data/portfolio.json";

const useScramble = (text, speed = 40, delay = 100) => {
  const [display, setDisplay] = useState("");

  useEffect(() => {
    let i = 0;
    const chars =
      "A B C D E F G H I J K L M N O P Q R S T U V W X Y Z a b c d e f g h i j k l m n o p q r s t u v w x y z + - × ÷ = ≠ < > ≤ ≥ % √ ∞ ± ∑ ∏ $ € £ ¥ ₹ @ # & * _ ~ ^ | \\ / ( ) [ ] { } . , ; : ? ! … ' 0 1 2 3 4 5 6 7 8 9";

    const start = setTimeout(() => {
      const interval = setInterval(() => {
        if (i <= text.length) {
          const scrambled = text
            .split("")
            .map((char, idx) =>
              idx < i
                ? char
                : chars[Math.floor(Math.random() * chars.length)]
            )
            .join("");
          setDisplay(scrambled);
          i++;
        } else {
          clearInterval(interval);
        }
      }, speed);
    }, delay);

    return () => clearTimeout(start);
  }, [text, speed, delay]);

  return display;
};

// eslint-disable-next-line react/prop-types
const ScrambleText = ({ children, speed, delay }) => {
  const scrambled = useScramble(children, speed, delay);
  return <>{scrambled}</>;
};

const certsData = portfolioData.certs;

const skillConfig = {
  "linux": { bg: "FCC624", logo: "linux", color: "black" },
  "bash": { bg: "4EAA25", logo: "gnubash", color: "white" },
  "windows": { bg: "0078D6", logo: "windows", color: "white" },
  "nginx": { bg: "009639", logo: "nginx", color: "white" },
  "let's encrypt": { bg: "003A70", logo: "letsencrypt", color: "white" },
  "prometheus": { bg: "E6522C", logo: "prometheus", color: "white" },
  "grafana": { bg: "F46800", logo: "grafana", color: "white" },
  "docker": { bg: "2496ED", logo: "docker", color: "white" },
  "docker compose": { bg: "2496ED", logo: "docker", color: "white" },
  "github actions": { bg: "2088FF", logo: "githubactions", color: "white" },
  "jenkins": { bg: "D24939", logo: "jenkins", color: "white" },
  "postgresql": { bg: "4169E1", logo: "postgresql", color: "white" },
  "mysql": { bg: "4479A1", logo: "mysql", color: "white" },
  "redis": { bg: "DC382D", logo: "redis", color: "white" },
  "python": { bg: "3776AB", logo: "python", color: "white" },
  "django": { bg: "092E20", logo: "django", color: "white" },
  "javascript": { bg: "F7DF1E", logo: "javascript", color: "black" },
  "php": { bg: "777BB4", logo: "php", color: "white" },
  "git": { bg: "F05032", logo: "git", color: "white" },
  "github": { bg: "181717", logo: "github", color: "white" },
  "postman": { bg: "FF6C37", logo: "postman", color: "white" },
  "dbeaver": { bg: "382923", logo: "dbeaver", color: "white" },
};

const ICON_KEYWORDS = [
  "github actions",
  "docker compose",
  "let's encrypt",
  "postgresql",
  "javascript",
  "prometheus",
  "dbeaver",
  "grafana",
  "jenkins",
  "postman",
  "windows",
  "python",
  "django",
  "docker",
  "github",
  "nginx",
  "mysql",
  "redis",
  "linux",
  "bash",
  "php",
  "git",
];

function findSkillConfig(label) {
  const lower = label.toLowerCase().trim();
  if (skillConfig[lower]) return skillConfig[lower];
  for (const key of ICON_KEYWORDS) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b${escaped}\\b`, "i").test(lower)) {
      return skillConfig[key];
    }
  }
  return null;
}

function detectBrand(label) {
  const lower = label.toLowerCase();
  if (/\baws\b/.test(lower)) return "aws";
  if (/\bazure\b/.test(lower)) return "azure";
  if (/\bdozzle\b/.test(lower)) return "dozzle";
  return null;
}

/**
 * Split category skill strings into `{ label, brand }` items:
 * - Splits top-level commas and "X and Y" phrases
 * - Expands parenthesized lists like "AWS (EC2, ECR)" or "Azure (VM, Functions)"
 *   while propagating the parent brand (`aws` / `azure`) to each child service
 */
function parseSkillTokens(text) {
  const topTokens = [];
  let current = "";
  let depth = 0;

  for (const ch of text) {
    if (ch === "(") depth++;
    if (ch === ")" && depth > 0) depth--;
    if (ch === "," && depth === 0) {
      if (current.trim()) topTokens.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) topTokens.push(current.trim());

  const result = [];
  for (const token of topTokens) {
    const parenMatch = token.match(/^(.+?)\s*\(([^)]+)\)$/);
    if (parenMatch) {
      const head = parenMatch[1].trim();
      const inner = parenMatch[2].trim();
      const parentBrand = detectBrand(head);

      if (/^basic exposure$/i.test(inner)) {
        const parts = head.split(/\s+and\s+/i);
        parts.forEach((p, idx) => {
          const clean = p.trim();
          if (clean) {
            const label = idx === parts.length - 1 ? `${clean} (${inner})` : clean;
            result.push({ label, brand: detectBrand(label) });
          }
        });
      } else {
        result.push({ label: head, brand: parentBrand });
        for (const sub of inner.split(",")) {
          const cleanSub = sub.trim();
          if (cleanSub) {
            result.push({ label: cleanSub, brand: detectBrand(cleanSub) || parentBrand });
          }
        }
      }
      continue;
    }

    const andParts = token.split(/\s+and\s+/i);
    if (andParts.length > 1) {
      const groupBrand = detectBrand(andParts[0]);
      for (const part of andParts) {
        const clean = part.trim();
        if (clean) {
          result.push({ label: clean, brand: detectBrand(clean) || groupBrand });
        }
      }
    } else {
      result.push({ label: token, brand: detectBrand(token) });
    }
  }

  return result;
}

// eslint-disable-next-line react/prop-types
const BrandIcon = ({ brand }) => {
  if (brand === "aws") {
    return (
      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" className="brand-svg">
        <path
          fill="#FF9900"
          d="M18.7 16.4c-1.8 1.3-4.4 2-6.7 2-3.2 0-6.1-1.2-8.3-3.2-.2-.2 0-.4.2-.3 2.4 1.4 5.3 2.2 8.4 2.2 2.1 0 4.3-.4 6.4-1.3.3-.1.6.3.3.6zm.8-.9c-.2-.3-1.5-.1-2.1-.1-.2 0-.2-.1 0-.2 1-.7 2.7-.5 2.9-.3.2.3-.1 2-.1 2.7-.1.2-.2.2-.3 0 .2-.6.5-1.8.3-2.1z"
        />
        <path
          fill="#FFFFFF"
          d="M6.8 11.4l-.8-3h1.2l.5 2.1.6-2.1h1l.6 2.1.5-2.1h1.2l-.8 3h-1.1l-.5-1.9-.5 1.9H6.8zm6.7 0c-.8 0-1.4-.3-1.4-.9 0-.4.2-.7.6-.8h-.5v-.8h2c.7 0 1.1.3 1.1.9v1.6h-1.1v-.3c-.2.2-.4.3-.7.3zm.4-.7c.3 0 .4-.2.4-.5v-.1h-.7c-.3 0-.4.1-.4.3s.2.3.7.3z"
        />
      </svg>
    );
  }
  if (brand === "azure") {
    return (
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" className="brand-svg">
        <path fill="#50E6FF" d="M13.1 3L5.6 17.5h4.3l3.9-8.1 3.1 6.2H11l-1.5 2.9H21L13.1 3z" />
        <path fill="#0078D4" d="M9.7 3L3 17.5h3.9L13.1 3H9.7z" />
      </svg>
    );
  }
  if (brand === "dozzle") {
    return (
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" className="brand-svg">
        <rect x="2" y="4" width="20" height="16" rx="3" fill="none" stroke="#47ffdd" strokeWidth="2" />
        <path d="M6 10l3 2.5L6 15m5 0h7" fill="none" stroke="#47ffdd" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  return null;
};

// eslint-disable-next-line react/prop-types
const SkillBadge = ({ name, brand }) => {
  const label = String(name);
  const config = findSkillConfig(label);
  if (config) {
    // shields.io requires -- to render a literal -
    const safeName = encodeURIComponent(label.replace(/-/g, "--"));
    const url = `https://img.shields.io/badge/-${safeName}-${config.bg}?style=for-the-badge&logo=${config.logo}&logoColor=${config.color}`;
    return <img src={url} alt={label} className="skill-badge" />;
  }
  if (brand) {
    return (
      <span className={`skill-badge-custom brand-${brand}`}>
        <BrandIcon brand={brand} />
        <span>{label}</span>
      </span>
    );
  }
  return <span className="skill-pill">{label}</span>;
};

const Certs = () => {
  const [badgeImages, setBadgeImages] = useState([]);

  useEffect(() => {
    const images = import.meta.glob("/src/assets/Badges/*.{png,jpg,jpeg,svg}", {
      eager: true,
      import: "default",
    });

    const imageList = Object.values(images);
    setBadgeImages(imageList);
  }, []);

  return (
    <div className="container">
      <div className="card">
        <h1><ScrambleText>Certifications</ScrambleText></h1>

        <div className="section-title">
          <ScrambleText>Courses &amp; Certifications</ScrambleText>
        </div>
        <ul className="skills-list">
          {certsData.certifications.map((cert, i) => (
            <li key={i}>
              • {cert.link ? (
                <a href={cert.link} target="_blank" rel="noopener noreferrer">
                  {cert.name}
                </a>
              ) : (
                cert.name
              )}
              , {cert.org} ({cert.year})
            </li>
          ))}
        </ul>

        <div className="section-title">
          <ScrambleText>Technical Skills</ScrambleText>
        </div>
        <div className="tech-skills-grid">
          {certsData.techSkills.map((item, i) => {
            if (item.includes(":")) {
              const colonIdx = item.indexOf(":");
              const category = item.slice(0, colonIdx).trim();
              const skills = item.slice(colonIdx + 1);
              const skillList = parseSkillTokens(skills);
              return (
                <div key={i} className="skill-category">
                  <h3 className="category-title">{category}</h3>
                  <div className="badge-grid">
                    {skillList.map((skill, idx) => (
                      <SkillBadge
                        name={skill.label}
                        brand={skill.brand}
                        key={`${skill.label}-${idx}`}
                      />
                    ))}
                  </div>
                </div>
              );
            }
            return (
              <div key={i} className="skill-category">
                <h3 className="category-title">General</h3>
                <div className="badge-grid">
                  <SkillBadge name={item.trim()} brand={detectBrand(item)} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="section-title">
          <ScrambleText>Badges</ScrambleText>
        </div>
        <div className="badges-slider">
          <div className="badges-track">
            {badgeImages.map((src, idx) => (
              <img key={`file-${idx}`} src={src} alt={`Badge ${idx + 1}`} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Certs;
