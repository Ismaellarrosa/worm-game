"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

const GRID_SIZE = 20;
const CELL_SIZE = 25;
const CANVAS_SIZE = GRID_SIZE * CELL_SIZE;
const INITIAL_SPEED = 150;
const MIN_SPEED = 60;
const SPEED_INCREMENT = 3;

type Point = { x: number; y: number };
type Direction = "UP" | "DOWN" | "LEFT" | "RIGHT";
type GameState = "START" | "PLAYING" | "GAME_OVER";
type ScoreEntry = { id: number; player_name: string; score: number; created_at: string };

function randomFood(snake: Point[]): Point {
  let food: Point;
  do {
    food = {
      x: Math.floor(Math.random() * GRID_SIZE),
      y: Math.floor(Math.random() * GRID_SIZE),
    };
  } while (snake.some((s) => s.x === food.x && s.y === food.y));
  return food;
}

const OPPOSITE: Record<Direction, Direction> = {
  UP: "DOWN",
  DOWN: "UP",
  LEFT: "RIGHT",
  RIGHT: "LEFT",
};

async function fetchRecentScores(): Promise<ScoreEntry[]> {
  const { data } = await supabase
    .from("scores")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(3);
  return data ?? [];
}

async function saveScore(score: number, playerName: string) {
  await supabase.from("scores").insert({ score, player_name: playerName });
}

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<GameState>("START");
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [recentScores, setRecentScores] = useState<ScoreEntry[]>([]);
  const [playerName, setPlayerName] = useState("");
  const [saving, setSaving] = useState(false);

  const snakeRef = useRef<Point[]>([{ x: 10, y: 10 }]);
  const dirRef = useRef<Direction>("RIGHT");
  const nextDirRef = useRef<Direction>("RIGHT");
  const foodRef = useRef<Point>({ x: 15, y: 10 });
  const speedRef = useRef(INITIAL_SPEED);
  const loopRef = useRef<ReturnType<typeof setTimeout>>();
  const scoreRef = useRef(0);

  // Load recent scores on mount
  useEffect(() => {
    fetchRecentScores().then(setRecentScores);
  }, []);

  const draw = useCallback(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#0a0a0a";
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    ctx.strokeStyle = "#1a1a1a";
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= GRID_SIZE; i++) {
      ctx.beginPath();
      ctx.moveTo(i * CELL_SIZE, 0);
      ctx.lineTo(i * CELL_SIZE, CANVAS_SIZE);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * CELL_SIZE);
      ctx.lineTo(CANVAS_SIZE, i * CELL_SIZE);
      ctx.stroke();
    }

    const food = foodRef.current;
    ctx.fillStyle = "#ff2d55";
    ctx.shadowColor = "#ff2d55";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(
      food.x * CELL_SIZE + CELL_SIZE / 2,
      food.y * CELL_SIZE + CELL_SIZE / 2,
      CELL_SIZE / 2 - 2,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.shadowBlur = 0;

    const snake = snakeRef.current;
    snake.forEach((seg, i) => {
      const t = 1 - i / snake.length;
      const g = Math.round(200 + 55 * t);
      ctx.fillStyle = `rgb(0, ${g}, 65)`;
      if (i === 0) {
        ctx.shadowColor = "#39ff14";
        ctx.shadowBlur = 10;
      }
      ctx.fillRect(
        seg.x * CELL_SIZE + 1,
        seg.y * CELL_SIZE + 1,
        CELL_SIZE - 2,
        CELL_SIZE - 2
      );
      ctx.shadowBlur = 0;
    });
  }, []);

  const tick = useCallback(() => {
    const snake = snakeRef.current;
    dirRef.current = nextDirRef.current;
    const dir = dirRef.current;

    const head = { ...snake[0] };
    if (dir === "UP") head.y--;
    if (dir === "DOWN") head.y++;
    if (dir === "LEFT") head.x--;
    if (dir === "RIGHT") head.x++;

    if (head.x < 0 || head.x >= GRID_SIZE || head.y < 0 || head.y >= GRID_SIZE) {
      setGameState("GAME_OVER");
      setHighScore((prev) => Math.max(prev, scoreRef.current));
      return;
    }

    if (snake.some((s) => s.x === head.x && s.y === head.y)) {
      setGameState("GAME_OVER");
      setHighScore((prev) => Math.max(prev, scoreRef.current));
      return;
    }

    snake.unshift(head);

    if (head.x === foodRef.current.x && head.y === foodRef.current.y) {
      scoreRef.current += 10;
      setScore(scoreRef.current);
      foodRef.current = randomFood(snake);
      speedRef.current = Math.max(MIN_SPEED, speedRef.current - SPEED_INCREMENT);
    } else {
      snake.pop();
    }

    draw();
    loopRef.current = setTimeout(tick, speedRef.current);
  }, [draw]);

  const startGame = useCallback(() => {
    snakeRef.current = [{ x: 10, y: 10 }];
    dirRef.current = "RIGHT";
    nextDirRef.current = "RIGHT";
    foodRef.current = randomFood(snakeRef.current);
    speedRef.current = INITIAL_SPEED;
    scoreRef.current = 0;
    setScore(0);
    setSaving(false);
    setGameState("PLAYING");
    draw();
    loopRef.current = setTimeout(tick, speedRef.current);
  }, [draw, tick]);

  const handleSaveScore = async () => {
    if (saving) return;
    setSaving(true);
    const name = playerName.trim() || "Anonymous";
    await saveScore(score, name);
    const scores = await fetchRecentScores();
    setRecentScores(scores);
    setSaving(false);
  };

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (gameState === "START") {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          startGame();
        }
        return;
      }

      if (gameState === "GAME_OVER") {
        return;
      }

      let newDir: Direction | null = null;
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") newDir = "UP";
      if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") newDir = "DOWN";
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") newDir = "LEFT";
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") newDir = "RIGHT";

      if (newDir && OPPOSITE[newDir] !== dirRef.current) {
        e.preventDefault();
        nextDirRef.current = newDir;
      }
    };

    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [gameState, startGame]);

  useEffect(() => {
    return () => {
      if (loopRef.current) clearTimeout(loopRef.current);
    };
  }, []);

  useEffect(() => {
    if (gameState !== "PLAYING" && loopRef.current) {
      clearTimeout(loopRef.current);
    }
  }, [gameState]);

  useEffect(() => {
    draw();
  }, [draw]);

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-[#0a0a0a] select-none">
      <div className="mb-4 flex items-center gap-8 font-mono text-sm">
        <span className="text-[#39ff14]">SCORE: {score}</span>
        <span className="text-zinc-500">HI: {highScore}</span>
      </div>

      <div className="relative">
        <canvas
          ref={canvasRef}
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          className="border border-zinc-800 rounded"
        />

        {gameState === "START" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 rounded">
            <h1 className="text-4xl font-bold text-[#39ff14] mb-2 font-mono">
              WORM
            </h1>
            <p className="text-zinc-400 text-sm mb-6 font-mono">
              Arrow keys or WASD to move
            </p>
            <button
              onClick={startGame}
              className="px-6 py-2 bg-[#39ff14] text-black font-mono font-bold rounded hover:bg-[#2de010] transition-colors cursor-pointer"
            >
              START
            </button>
            <p className="text-zinc-600 text-xs mt-4 font-mono">
              or press SPACE / ENTER
            </p>
          </div>
        )}

        {gameState === "GAME_OVER" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 rounded">
            <h2 className="text-3xl font-bold text-[#ff2d55] mb-2 font-mono">
              GAME OVER
            </h2>
            <p className="text-zinc-400 text-lg mb-4 font-mono">
              Score: {score}
            </p>

            {!saving && (
              <div className="flex flex-col items-center gap-2 mb-4">
                <input
                  type="text"
                  placeholder="Your name"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  maxLength={20}
                  className="px-3 py-1.5 bg-zinc-900 border border-zinc-700 rounded text-white font-mono text-sm text-center w-48 focus:outline-none focus:border-[#39ff14]"
                />
                <button
                  onClick={handleSaveScore}
                  className="px-4 py-1.5 bg-[#ff2d55] text-white font-mono font-bold text-sm rounded hover:bg-[#e0264b] transition-colors cursor-pointer"
                >
                  SAVE SCORE
                </button>
              </div>
            )}

            <button
              onClick={startGame}
              className="px-6 py-2 bg-[#39ff14] text-black font-mono font-bold rounded hover:bg-[#2de010] transition-colors cursor-pointer"
            >
              PLAY AGAIN
            </button>
          </div>
        )}
      </div>

      {/* Recent Scores */}
      <div className="mt-6 w-[500px]">
        <h3 className="text-zinc-500 font-mono text-xs mb-2 text-center">
          RECENT SCORES
        </h3>
        {recentScores.length === 0 ? (
          <p className="text-zinc-700 font-mono text-xs text-center">
            No scores yet. Be the first!
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            {recentScores.map((entry, i) => (
              <div
                key={entry.id}
                className="flex items-center justify-between px-4 py-1.5 bg-zinc-900/50 rounded font-mono text-xs"
              >
                <span className="text-zinc-500">#{i + 1}</span>
                <span className="text-zinc-300">{entry.player_name}</span>
                <span className="text-[#39ff14]">{entry.score}</span>
                <span className="text-zinc-600">
                  {new Date(entry.created_at).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
