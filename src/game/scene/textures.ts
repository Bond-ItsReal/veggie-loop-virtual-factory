import * as THREE from "three";

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;

export function canvasTex(w: number, h: number, draw: Draw, repeat = false) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (g) draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Deterministic 0..1 value per instance. */
export const rnd = (i: number, k = 0) => {
  const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

const speckle = (g: CanvasRenderingContext2D, w: number, h: number, base: string, dots: string[], n: number) => {
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    g.fillStyle = dots[i % dots.length] ?? base;
    g.fillRect(rnd(i, 1) * w, rnd(i, 2) * h, 1 + rnd(i, 3) * 3, 1 + rnd(i, 4) * 3);
  }
};

export const grassTexture = () =>
  canvasTex(256, 256, (g, w, h) => speckle(g, w, h, "#6f9f3d", ["#5d8c33", "#84b24a", "#7aa843", "#93b85a"], 2600), true);

export const concreteTexture = () =>
  canvasTex(256, 256, (g, w, h) => {
    speckle(g, w, h, "#b9b4a8", ["#aaa598", "#c6c1b6", "#a39e92"], 1800);
    g.strokeStyle = "#8f8a7e";
    g.lineWidth = 2;
    g.strokeRect(0, 0, w, h);
  }, true);

export const beltTexture = () =>
  canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = "#2a2e33";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#454b52";
    for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 6, h);
    g.fillStyle = "#f2b705";
    g.fillRect(0, 0, w, 4);
    g.fillRect(0, h - 4, w, 4);
  }, true);

export const roadTexture = () =>
  canvasTex(256, 256, (g, w, h) => {
    speckle(g, w, h, "#4a4d52", ["#55585e", "#3f4246", "#5d6066"], 1500);
    g.fillStyle = "#f4f1e6";
    g.fillRect(0, 10, w, 6);
    g.fillRect(0, h - 16, w, 6);
    g.fillStyle = "#f2c230";
    g.fillRect(40, h / 2 - 4, 150, 8);
  }, true);

/** Junctions share the road's asphalt, without lane lines crossing each other. */
export const asphaltTexture = () =>
  canvasTex(256, 256, (g, w, h) => speckle(g, w, h, "#4a4d52", ["#55585e", "#3f4246", "#5d6066"], 1500), true);

export const windowTexture = () =>
  canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 4; x++) {
        g.fillStyle = rnd(x, y) > 0.3 ? "#3d5a73" : "#f5d77a";
        g.fillRect(8 + x * 30, 8 + y * 24, 20, 15);
      }
  });

export const gridTexture = () =>
  canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = "#5f6b76";
    g.lineWidth = 3;
    for (let i = 0; i <= 16; i++) {
      g.beginPath();
      g.moveTo(i * 16, 0);
      g.lineTo(i * 16, h);
      g.moveTo(0, i * 16);
      g.lineTo(w, i * 16);
      g.stroke();
    }
  });

const FONT = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';

/** A sign; with `n` it becomes a green numbered process label. */
export const signTexture = (title: string, sub: string, n?: number) =>
  canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = n ? "#1f8a45" : "#143524";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = n ? "#ffffff" : "#f2b705";
    g.lineWidth = 8;
    g.strokeRect(4, 4, w - 8, h - 8);
    g.textAlign = "center";
    const left = n ? 112 : 0;
    if (n) {
      g.fillStyle = "#f2c230";
      g.beginPath();
      g.arc(64, h / 2, 44, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#143524";
      g.font = `700 64px ${FONT}`;
      g.fillText(String(n), 64, h / 2 + 22);
    }
    const cx = (w + left) / 2;
    g.fillStyle = "#ffffff";
    g.font = `700 50px ${FONT}`;
    g.fillText(title, cx, 58, w - left - 30);
    g.fillStyle = n ? "#eaffd9" : "#f2c94c";
    g.font = `600 32px ${FONT}`;
    g.fillText(sub, cx, 102, w - left - 30);
  });

export const bubbleTexture = () =>
  canvasTex(256, 128, (g, w) => {
    g.fillStyle = "#ffffff";
    g.strokeStyle = "#1f3d2b";
    g.lineWidth = 6;
    g.beginPath();
    g.roundRect(6, 6, w - 12, 86, 26);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(100, 90);
    g.lineTo(128, 124);
    g.lineTo(150, 90);
    g.fill();
    g.stroke();
    g.fillStyle = "#1f3d2b";
    g.font = `700 44px ${FONT}`;
    g.textAlign = "center";
    g.fillText("Thank you! \u2665", w / 2, 64);
  });

const title = (g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, fill = "#ffffff") => {
  g.font = `700 ${size}px ${FONT}`;
  g.textAlign = "center";
  g.lineWidth = size / 8;
  g.strokeStyle = "#16301f";
  g.strokeText(text, x, y);
  g.fillStyle = fill;
  g.fillText(text, x, y);
};
const circle = (g: CanvasRenderingContext2D, x: number, y: number, r: number, c: string, sy = 1) => {
  g.fillStyle = c;
  g.beginPath();
  g.ellipse(x, y, r, r * sy, 0, 0, Math.PI * 2);
  g.fill();
};
const leaf = (g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, c: string) => {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = c;
  g.beginPath();
  g.ellipse(r, 0, r, r * 0.42, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
};

/** Four hand-drawn AgroLoop wall paintings. */
export const muralTexture = (kind: number) =>
  canvasTex(1024, 256, (g, w, h) => {
    if (kind === 0) {
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#ffd27a");
      sky.addColorStop(1, "#ff9a5a");
      g.fillStyle = sky;
      g.fillRect(0, 0, w, h);
      circle(g, 170, 110, 62, "#fff3c4");
      circle(g, 250, 300, 380, "#3f8f3a", 0.42);
      circle(g, 760, 310, 420, "#2f7a35", 0.4);
      for (let i = 0; i < 14; i++) leaf(g, 60 + i * 70, 236, 16, -1.2 + (i % 3) * 0.4, "#9bd45a");
      title(g, "AGROLOOP", 600, 130, 130);
      title(g, "VEGETABLE WASTE  \u2192  POWDER  \u2192  NEW LIFE", 600, 190, 40, "#fff3c4");
    } else if (kind === 1) {
      g.fillStyle = "#1c7c74";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) circle(g, rnd(i, 5) * w, rnd(i, 6) * h, 6, "#2a9188");
      // carrot
      g.fillStyle = "#f08a24";
      g.beginPath();
      g.moveTo(70, 70);
      g.lineTo(150, 70);
      g.lineTo(110, 230);
      g.fill();
      leaf(g, 110, 72, 26, -1.9, "#6cc24a");
      leaf(g, 110, 72, 26, -1.2, "#6cc24a");
      // tomato, eggplant, cabbage, corn
      circle(g, 250, 150, 62, "#e03c31");
      leaf(g, 250, 92, 16, -0.5, "#3f8f3a");
      leaf(g, 250, 92, 16, -2.6, "#3f8f3a");
      circle(g, 400, 150, 48, "#6a2c91", 1.6);
      leaf(g, 400, 76, 20, -1.6, "#3f8f3a");
      circle(g, 540, 160, 66, "#8ccf5a");
      circle(g, 540, 160, 44, "#a9df7a");
      circle(g, 540, 160, 22, "#c8ee9d");
      title(g, "NOTHING WASTED", 800, 120, 78, "#ffe08a");
      title(g, "every peel has a purpose", 800, 180, 42);
    } else if (kind === 2) {
      g.fillStyle = "#f6edd3";
      g.fillRect(0, 0, w, h);
      const steps: [string, string][] = [["FARM", "#3f8f3a"], ["MARKET", "#f08a24"], ["WASTE", "#8a6a3a"], ["POWDER", "#d9b44a"], ["SOIL", "#5b3b1e"]];
      steps.forEach(([name, c], i) => {
        const x = 110 + i * 160;
        circle(g, x, 110, 58, c);
        title(g, name, x, 124, 36);
        if (i < steps.length - 1) {
          g.fillStyle = "#16301f";
          g.fillRect(x + 64, 104, 22, 12);
          g.beginPath();
          g.moveTo(x + 84, 92);
          g.lineTo(x + 102, 110);
          g.lineTo(x + 84, 128);
          g.fill();
        }
      });
      g.strokeStyle = "#16301f";
      g.lineWidth = 10;
      g.beginPath();
      g.moveTo(750, 176);
      g.quadraticCurveTo(430, 262, 110, 180);
      g.stroke();
      title(g, "THE LOOP", 900, 110, 70, "#3f8f3a");
      title(g, "never ends", 900, 170, 46, "#f08a24");
    } else {
      g.fillStyle = "#184a2c";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 12; i++) {
        g.strokeStyle = "#f2c230";
        g.lineWidth = 6;
        g.beginPath();
        g.moveTo(200, 150);
        g.lineTo(200 + Math.cos(-i * 0.28) * 260, 150 + Math.sin(-i * 0.28) * 260);
        g.stroke();
      }
      circle(g, 200, 250, 200, "#5b3b1e", 0.4);
      g.strokeStyle = "#8ccf5a";
      g.lineWidth = 14;
      g.beginPath();
      g.moveTo(200, 190);
      g.lineTo(200, 90);
      g.stroke();
      leaf(g, 200, 100, 44, -0.6, "#8ccf5a");
      leaf(g, 200, 120, 44, -2.5, "#a9df7a");
      title(g, "FEED THE SOIL", 680, 120, 88, "#ffe08a");
      title(g, "AgroLoop powder grows tomorrow's harvest", 680, 184, 40);
    }
  });

/** AgroLoop logo for the side of the delivery truck. */
export const logoTexture = () =>
  canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = "#f6f1e3";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#2e9e4f";
    g.fillRect(0, h - 34, w, 34);
    leaf(g, 34, 170, 44, -0.6, "#3f8f3a");
    leaf(g, 34, 170, 38, -1.5, "#8ccf5a");
    title(g, "AgroLoop", 310, 132, 100, "#2e9e4f");
    g.fillStyle = "#16301f";
    g.font = `600 30px ${FONT}`;
    g.fillText("vegetable waste \u2192 powder", 310, 184);
  });

/** The big AGROLOOP INDUSTRIES sign on the factory walls. */
export const factorySignTexture = () =>
  canvasTex(1024, 384, (g, w, h) => {
    g.fillStyle = "#f7faf5";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#1f8a45";
    g.lineWidth = 14;
    g.strokeRect(7, 7, w - 14, h - 14);
    circle(g, 150, 150, 100, "#1f8a45");
    leaf(g, 96, 190, 62, -0.7, "#ffffff");
    leaf(g, 96, 190, 50, -1.6, "#bfe8a8");
    g.textAlign = "center";
    g.fillStyle = "#1f8a45";
    g.font = `700 150px ${FONT}`;
    g.fillText("AGROLOOP", 630, 160, 720);
    g.fillStyle = "#3b4650";
    g.font = `600 76px ${FONT}`;
    g.fillText("I N D U S T R I E S", 630, 240, 700);
    g.fillStyle = "#1f8a45";
    g.fillRect(40, 280, w - 80, 70);
    g.fillStyle = "#ffffff";
    g.font = `700 46px ${FONT}`;
    g.fillText("VEGETABLE-WASTE RECYCLING FACTORY", w / 2, 332, w - 120);
  });
