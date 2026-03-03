import { createGame } from "./game/game.js";

const canvas = document.getElementById("canvas");
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error("No canvas element found with id='canvas'");
}

createGame(canvas);
