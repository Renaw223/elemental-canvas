import "./style.css";
import { CONFIG } from "./config";

// Boot screen only: proves that Vite, TypeScript, the config, and the canvas are wired up.
// The real game replaces this in the next step.

const canvas = document.querySelector<HTMLCanvasElement>("#game");
if (!canvas) throw new Error("Missing #game canvas");

const { width, height } = CONFIG.grid;
canvas.width = width;
canvas.height = height;

const ctx = canvas.getContext("2d");
if (!ctx) throw new Error("2D canvas is not supported");

const sky = ctx.createLinearGradient(0, 0, 0, height);
sky.addColorStop(0, "#1b2a5a");
sky.addColorStop(1, "#6a4c93");
ctx.fillStyle = sky;
ctx.fillRect(0, 0, width, height);

ctx.fillStyle = "#ffd166";
ctx.font = "10px monospace";
ctx.textAlign = "center";
ctx.fillText("Elemental Canvas", width / 2, height / 2 - 4);
ctx.fillStyle = "#cdd6f4";
ctx.fillText(`setup OK  ${width}x${height}`, width / 2, height / 2 + 10);
