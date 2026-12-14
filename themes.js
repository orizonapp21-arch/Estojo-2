// Galeria de temas gerados por código (não dependem de arquivos externos).

export const GALLERY = [
  { id: "azul", name: "Azul noturno", stops: ["#1b5cc4", "#0a1630"], accent: "#35d0ff", pattern: "grid" },
  { id: "violeta", name: "Violeta", stops: ["#7a3fd1", "#1b1240"], accent: "#c9a4ff", pattern: "rings" },
  { id: "verde", name: "Verde neon", stops: ["#14a37a", "#06201f"], accent: "#7dffcf", pattern: "diag" },
  { id: "por", name: "Pôr do sol", stops: ["#ff6b4a", "#3a1450"], accent: "#ffd6a0", pattern: "rings" },
  { id: "grafite", name: "Grafite", stops: ["#3b4352", "#0b0e14"], accent: "#9fb4d6", pattern: "grid" },
  { id: "ciano", name: "Gelo", stops: ["#2cc7e8", "#0b2b4d"], accent: "#ffffff", pattern: "diag" },
];

export function renderTheme(def, w = 480, h = 640) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, w * 0.6, h);
  g.addColorStop(0, def.stops[0]);
  g.addColorStop(1, def.stops[1]);
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);

  const unit = Math.min(w, h);
  x.strokeStyle = "rgba(255,255,255,.07)";
  x.lineWidth = Math.max(1, unit / 240);
  if (def.pattern === "grid") {
    const step = unit / 10;
    for (let i = 0; i <= w; i += step) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); }
    for (let j = 0; j <= h; j += step) { x.beginPath(); x.moveTo(0, j); x.lineTo(w, j); x.stroke(); }
  } else if (def.pattern === "rings") {
    for (let r = unit * 0.15; r < unit * 1.2; r += unit * 0.12) { x.beginPath(); x.arc(w * 0.75, h * 0.25, r, 0, Math.PI * 2); x.stroke(); }
  } else if (def.pattern === "diag") {
    for (let i = -h; i < w; i += unit / 8) { x.beginPath(); x.moveTo(i, h); x.lineTo(i + h, 0); x.stroke(); }
  }

  const glow = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, unit * 0.45);
  glow.addColorStop(0, "rgba(255,255,255,.16)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = glow;
  x.fillRect(0, 0, w, h);

  x.fillStyle = "#ffffff";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.font = `800 ${unit * 0.3}px system-ui, sans-serif`;
  x.fillText("A9", w / 2, h / 2);
  x.fillStyle = def.accent;
  x.fillRect(w / 2 - unit * 0.1, h / 2 + unit * 0.2, unit * 0.2, Math.max(3, unit * 0.012));
  return c.toDataURL("image/jpeg", 0.9);
}
