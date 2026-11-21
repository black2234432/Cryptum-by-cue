"use client";

import Image from "next/image";
import { Chess, type Square } from "chess.js";
import {
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clock3,
  Crown,
  Flame,
  Maximize2,
  Menu,
  Minimize2,
  Plus,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Swords,
  Timer,
  Trophy,
  Users,
  Volume2,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { WalletGate } from "./components/WalletGate";
import { ParallaxLanding } from "./components/ParallaxLanding";
import { ChessPiece } from "./components/ChessPiece";
import { useSounds } from "./components/SoundProvider";
import { quoteEqualStake } from "@/lib/wager";

type Tab = "Jouer" | "Tournois" | "Classement" | "Profil";
type PromotionPiece = "q" | "r" | "b" | "n";

type PendingPromotion = {
  from: Square;
  to: Square;
  color: "w" | "b";
};

type PendingPremove = {
  from: Square;
  to: Square;
  promotion?: PromotionPiece;
};

type FullscreenMode = "native" | "fallback" | null;

type DailyPuzzle = {
  id: string;
  fen: string;
  solutions: { from: Square; to: Square; promotion?: PromotionPiece }[];
};

type DailyProgress = {
  startedIds: string[];
  solvedIds: string[];
  xp: number;
};

const DAILY_PUZZLE_XP = 10;
const DAILY_PUZZLE_LIMIT = 3;
const dailyPuzzleBank: DailyPuzzle[] = [
  { id: "corner-queen-a1", fen: "7k/6pp/8/8/8/8/8/Q5K1 w - - 0 1", solutions: [{ from: "a1", to: "a8" }] },
  { id: "file-queen-c3", fen: "7k/6pp/8/8/8/2Q5/6PP/6K1 w - - 0 1", solutions: [{ from: "c3", to: "c8" }] },
  { id: "diagonal-queen-g2", fen: "7k/6pp/8/8/8/8/6Q1/6K1 w - - 0 1", solutions: [{ from: "g2", to: "a8" }] },
  { id: "corner-queen-b1", fen: "7k/6pp/8/8/8/8/8/1Q4K1 w - - 0 1", solutions: [{ from: "b1", to: "b8" }] },
  { id: "file-queen-d3", fen: "7k/6pp/8/8/8/3Q4/8/6K1 w - - 0 1", solutions: [{ from: "d3", to: "d8" }] },
  { id: "diagonal-queen-g3", fen: "7k/6pp/8/8/8/6Q1/8/6K1 w - - 0 1", solutions: [{ from: "g3", to: "b8" }] },
  { id: "file-queen-e3", fen: "7k/6pp/8/8/8/4Q3/8/6K1 w - - 0 1", solutions: [{ from: "e3", to: "e8" }] },
  { id: "diagonal-queen-g4", fen: "7k/6pp/8/8/6Q1/8/8/6K1 w - - 0 1", solutions: [{ from: "g4", to: "c8" }] },
  { id: "file-queen-f2", fen: "7k/6pp/8/8/8/8/5Q2/6K1 w - - 0 1", solutions: [{ from: "f2", to: "f8" }] },
];

function dailyPuzzleDateKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function puzzlesForDate(dateKey: string) {
  const dayNumber = Math.floor(new Date(`${dateKey}T00:00:00Z`).getTime() / 86_400_000);
  const start = ((dayNumber * DAILY_PUZZLE_LIMIT) % dailyPuzzleBank.length + dailyPuzzleBank.length) % dailyPuzzleBank.length;
  return Array.from({ length: DAILY_PUZZLE_LIMIT }, (_, index) => dailyPuzzleBank[(start + index) % dailyPuzzleBank.length]);
}

const formatSeconds: Record<string, number> = { Bullet: 60, Blitz: 180, Rapide: 600 };

function formatTime(seconds: number) {
  const mins = Math.floor(seconds / 60).toString().padStart(2, "0");
  const secs = Math.max(0, seconds % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

function ChessBoard({
  initialSeconds,
  puzzleLaunch,
  onPuzzleSolved,
}: {
  initialSeconds: number;
  puzzleLaunch: { puzzle: DailyPuzzle; dateKey: string; token: number } | null;
  onPuzzleSolved: (puzzleId: string, dateKey: string) => void;
}) {
  const { enabled: soundOn, playGameplay } = useSounds();
  const [fen, setFen] = useState(() => new Chess().fen());
  const [selected, setSelected] = useState<Square | null>(null);
  const [activePuzzle, setActivePuzzle] = useState<DailyPuzzle | null>(null);
  const [activePuzzleDateKey, setActivePuzzleDateKey] = useState("");
  const [puzzleSolved, setPuzzleSolved] = useState(false);
  const [premoveSource, setPremoveSource] = useState<Square | null>(null);
  const [pendingPremove, setPendingPremove] = useState<PendingPremove | null>(null);
  const [focusedSquare, setFocusedSquare] = useState<Square>("a8");
  const [promotionPending, setPromotionPending] = useState<PendingPromotion | null>(null);
  const [boardAnnouncement, setBoardAnnouncement] = useState("");
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [whiteSeconds, setWhiteSeconds] = useState(initialSeconds);
  const [blackSeconds, setBlackSeconds] = useState(initialSeconds);
  const [paused, setPaused] = useState(false);
  const [fullscreenMode, setFullscreenMode] = useState<FullscreenMode>(null);
  const gameCardRef = useRef<HTMLElement>(null);
  const fullscreenButtonRef = useRef<HTMLButtonElement>(null);
  const fullscreenReturnFocusRef = useRef<HTMLElement | null>(null);
  const fullscreenModeRef = useRef<FullscreenMode>(null);
  const pendingPremoveRef = useRef<PendingPremove | null>(null);
  const squareRefs = useRef(new Map<Square, HTMLButtonElement>());
  const promotionRefs = useRef<Record<PromotionPiece, HTMLButtonElement | null>>({ q: null, r: null, b: null, n: null });
  const game = useMemo(() => new Chess(fen), [fen]);
  const possibleMoves = useMemo(() => {
    if (!selected) return [] as Square[];
    return game.moves({ square: selected, verbose: true }).map((move) => move.to);
  }, [game, selected]);

  function updatePendingPremove(premove: PendingPremove | null) {
    pendingPremoveRef.current = premove;
    setPendingPremove(premove);
  }

  function updateFullscreenMode(mode: FullscreenMode) {
    fullscreenModeRef.current = mode;
    setFullscreenMode(mode);
  }

  function clearPremove() {
    updatePendingPremove(null);
    setPremoveSource(null);
  }

  function cancelPremove() {
    if (!pendingPremoveRef.current && !premoveSource) return;
    clearPremove();
    setBoardAnnouncement("Prémouvement annulé.");
  }

  async function toggleFullscreen() {
    const card = gameCardRef.current;
    if (!card) return;

    if (fullscreenModeRef.current === "native") {
      try {
        await document.exitFullscreen();
      } catch {
        updateFullscreenMode(null);
        window.requestAnimationFrame(() => (fullscreenReturnFocusRef.current ?? fullscreenButtonRef.current)?.focus());
      }
      return;
    }
    if (fullscreenModeRef.current === "fallback") {
      updateFullscreenMode(null);
      window.requestAnimationFrame(() => (fullscreenReturnFocusRef.current ?? fullscreenButtonRef.current)?.focus());
      return;
    }

    fullscreenReturnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : fullscreenButtonRef.current;
    if (typeof card.requestFullscreen === "function") {
      try {
        await card.requestFullscreen();
        updateFullscreenMode("native");
        return;
      } catch {
        // Keep a keyboard-accessible in-page fullscreen fallback when browser fullscreen is unavailable.
      }
    }
    updateFullscreenMode("fallback");
  }

  useEffect(() => {
    if (promotionPending) promotionRefs.current.q?.focus();
  }, [promotionPending]);

  useEffect(() => {
    if (!puzzleLaunch) return;
    setActivePuzzle(puzzleLaunch.puzzle);
    setActivePuzzleDateKey(puzzleLaunch.dateKey);
    setPuzzleSolved(false);
    setFen(puzzleLaunch.puzzle.fen);
    setSelected(null);
    clearPremove();
    setPromotionPending(null);
    setLastMove(null);
    setPaused(false);
    setWhiteSeconds(initialSeconds);
    setBlackSeconds(initialSeconds);
    setBoardAnnouncement("Défi du jour chargé. Trouvez le mat en un coup.");
  }, [puzzleLaunch?.token, initialSeconds]);

  useEffect(() => {
    function handleFullscreenChange() {
      const active = document.fullscreenElement === gameCardRef.current;
      if (active) {
        updateFullscreenMode("native");
      } else if (fullscreenModeRef.current === "native") {
        updateFullscreenMode(null);
        window.requestAnimationFrame(() => (fullscreenReturnFocusRef.current ?? fullscreenButtonRef.current)?.focus());
      }
    }
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  useEffect(() => {
    function handleWalletDisconnect() {
      if (!pendingPremoveRef.current && !premoveSource) return;
      clearPremove();
      setBoardAnnouncement("Prémouvement annulé après la déconnexion du wallet.");
    }
    window.addEventListener("cryptum:wallet-disconnected", handleWalletDisconnect);
    return () => window.removeEventListener("cryptum:wallet-disconnected", handleWalletDisconnect);
  }, [premoveSource]);

  useEffect(() => {
    if (paused || game.isGameOver()) return;
    const timer = window.setInterval(() => {
      if (game.turn() === "w") setWhiteSeconds((value) => Math.max(0, value - 1));
      else setBlackSeconds((value) => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [fen, game, paused]);

  function focusSquare(square: Square) {
    setFocusedSquare(square);
    squareRefs.current.get(square)?.focus();
  }

  function applyMove(from: Square, to: Square, promotion?: PromotionPiece) {
    const nextGame = new Chess(fen);
    const playedMove = nextGame.move({ from, to, ...(promotion ? { promotion } : {}) });
    if (activePuzzle && !puzzleSolved) {
      const isSolution = activePuzzle.solutions.some((solution) => solution.from === from && solution.to === to && (solution.promotion ?? undefined) === (promotion ?? undefined));
      if (!isSolution || !nextGame.isCheckmate()) {
        setSelected(null);
        setBoardAnnouncement("Coup légal, mais ce n’est pas le mat recherché. Réessayez.");
        return;
      }
    }
    const cue = nextGame.isCheckmate()
      ? "chess-checkmate"
      : nextGame.isDraw()
        ? "chess-draw"
        : nextGame.isCheck()
          ? "chess-check"
          : playedMove.captured
            ? "chess-capture"
            : playedMove.promotion
              ? "chess-promotion"
              : "chess-move";
    playGameplay(cue);

    let premovePlayed: { from: Square; to: Square; san: string } | null = null;
    let premoveFailed = false;
    const queuedPremove = !activePuzzle && game.turn() === "b" ? pendingPremoveRef.current : null;
    if (queuedPremove && nextGame.turn() === "w") {
      updatePendingPremove(null);
      setPremoveSource(null);
      if (!nextGame.isGameOver()) {
        try {
          const premove = nextGame.move({
            from: queuedPremove.from,
            to: queuedPremove.to,
            ...(queuedPremove.promotion ? { promotion: queuedPremove.promotion } : {}),
          });
          premovePlayed = { from: premove.from, to: premove.to, san: premove.san };
          const premoveCue = nextGame.isCheckmate()
            ? "chess-checkmate"
            : nextGame.isDraw()
              ? "chess-draw"
              : nextGame.isCheck()
                ? "chess-check"
                : premove.captured
                  ? "chess-capture"
                  : premove.promotion
                    ? "chess-promotion"
                    : "chess-move";
          playGameplay(premoveCue);
        } catch {
          premoveFailed = true;
        }
      } else {
        premoveFailed = true;
      }
    }

    setFen(nextGame.fen());
    setLastMove({ from: premovePlayed?.from ?? from, to: premovePlayed?.to ?? to });
    setSelected(null);
    setPromotionPending(null);
    const turnAnnouncement = nextGame.isGameOver() ? "La partie est terminée." : nextGame.turn() === "w" ? "Aux blancs de jouer." : "Aux noirs de jouer.";
    const premoveAnnouncement = premovePlayed
      ? ` Prémouvement exécuté : ${premovePlayed.san}.`
      : premoveFailed
        ? " Prémouvement annulé : ce coup n’est plus légal."
        : "";
    if (activePuzzle) {
      setPuzzleSolved(true);
      onPuzzleSolved(activePuzzle.id, activePuzzleDateKey);
      setBoardAnnouncement(`Solution : ${playedMove.san}. Défi résolu, plus ${DAILY_PUZZLE_XP} XP locaux.`);
    } else {
      setBoardAnnouncement(`Coup ${playedMove.san}.${premoveAnnouncement} ${turnAnnouncement}`);
    }
    const focusTarget = premovePlayed?.to ?? to;
    setFocusedSquare(focusTarget);
    window.requestAnimationFrame(() => squareRefs.current.get(focusTarget)?.focus());
  }

  function moveTo(square: Square) {
    if (promotionPending || puzzleSolved) return;
    const piece = game.get(square);

    if (game.turn() === "b" && !game.isGameOver()) {
      if (premoveSource) {
        if (premoveSource === square) {
          setPremoveSource(null);
          setBoardAnnouncement("Choix du prémouvement annulé.");
          return;
        }
        const sourcePiece = game.get(premoveSource);
        const promotion = sourcePiece?.type === "p" && square[1] === "8" ? "q" : undefined;
        updatePendingPremove({ from: premoveSource, to: square, ...(promotion ? { promotion } : {}) });
        setPremoveSource(null);
        setSelected(null);
        setBoardAnnouncement(`Prémouvement en attente : ${premoveSource} vers ${square}.${promotion ? " Promotion en dame par défaut." : ""} Il sera joué seulement s’il est légal après le coup adverse.`);
        return;
      }

      if (piece?.color === "w") {
        const replacing = Boolean(pendingPremoveRef.current);
        updatePendingPremove(null);
        setSelected(null);
        setPremoveSource(square);
        setBoardAnnouncement(`${replacing ? "Choisissez une destination pour remplacer le prémouvement. " : ""}Pièce blanche en ${square} choisie pour le prémouvement. Cliquez sur une destination.`);
        return;
      }
    }

    if (selected === square) {
      setSelected(null);
      setBoardAnnouncement("Sélection annulée.");
      return;
    }
    if (!selected) {
      if (piece && piece.color === game.turn()) {
        setSelected(square);
        setBoardAnnouncement(`Pièce sélectionnée en ${square}. Choisissez une case de destination.`);
      }
      return;
    }
    const needsPromotion = game.moves({ square: selected, verbose: true }).some((move) => move.to === square && move.promotion);
    if (needsPromotion) {
      setPromotionPending({ from: selected, to: square, color: game.turn() });
      return;
    }
    try {
      applyMove(selected, square);
    } catch {
      const piece = game.get(square);
      if (piece && piece.color === game.turn()) {
        setSelected(square);
        setBoardAnnouncement(`Coup illégal. Pièce sélectionnée en ${square}.`);
      } else {
        setSelected(null);
        setBoardAnnouncement("Coup illégal. Sélection annulée.");
      }
    }
  }

  function choosePromotion(piece: PromotionPiece) {
    if (!promotionPending) return;
    applyMove(promotionPending.from, promotionPending.to, piece);
  }

  function cancelPromotion() {
    if (!promotionPending) return;
    const source = promotionPending.from;
    setPromotionPending(null);
    setSelected(source);
    focusSquare(source);
  }

  function handleSquareKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, square: Square) {
    const row = 8 - Number(square[1]);
    const column = square.charCodeAt(0) - 97;
    let nextRow = row;
    let nextColumn = column;

    if (event.key === "ArrowUp") nextRow -= 1;
    else if (event.key === "ArrowDown") nextRow += 1;
    else if (event.key === "ArrowLeft") nextColumn -= 1;
    else if (event.key === "ArrowRight") nextColumn += 1;
    else if (event.key === "Home") {
      nextRow = event.ctrlKey ? 0 : row;
      nextColumn = 0;
    } else if (event.key === "End") {
      nextRow = event.ctrlKey ? 7 : row;
      nextColumn = 7;
    } else {
      return;
    }

    event.preventDefault();
    if (nextRow < 0 || nextRow > 7 || nextColumn < 0 || nextColumn > 7) return;
    focusSquare(`${String.fromCharCode(97 + nextColumn)}${8 - nextRow}` as Square);
  }

  function handleBoardKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      if (promotionPending) cancelPromotion();
      if (pendingPremoveRef.current || premoveSource) cancelPremove();
      if (selected) {
        setSelected(null);
        setBoardAnnouncement("Sélection annulée.");
      }
      if (fullscreenModeRef.current === "native") {
        void document.exitFullscreen().catch(() => undefined);
      } else if (fullscreenModeRef.current === "fallback") {
        updateFullscreenMode(null);
        window.requestAnimationFrame(() => (fullscreenReturnFocusRef.current ?? fullscreenButtonRef.current)?.focus());
      }
      return;
    }

    if (event.key === "Tab" && fullscreenModeRef.current === "fallback") {
      const card = gameCardRef.current;
      if (!card) return;
      const focusable = Array.from(card.querySelectorAll<HTMLElement>(
        'button:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      ));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !card.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !card.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  function resetBoard() {
    setFen(activePuzzle ? activePuzzle.fen : new Chess().fen());
    setSelected(null);
    clearPremove();
    setPromotionPending(null);
    setLastMove(null);
    setPuzzleSolved(false);
    setBoardAnnouncement(activePuzzle ? "Défi réinitialisé. Trouvez le mat en un coup." : "Nouvelle partie prête. Aux blancs de jouer.");
    setWhiteSeconds(initialSeconds);
    setBlackSeconds(initialSeconds);
    setPaused(false);
  }

  function exitPuzzle() {
    setActivePuzzle(null);
    setPuzzleSolved(false);
    setFen(new Chess().fen());
    setSelected(null);
    clearPremove();
    setPromotionPending(null);
    setLastMove(null);
    setBoardAnnouncement("Retour à la partie d’entraînement.");
  }

  const stateLabel = activePuzzle
    ? puzzleSolved ? "Défi résolu" : "Trouvez le mat en un coup"
    : game.isCheckmate()
      ? "Échec et mat"
      : game.isDraw()
        ? "Partie nulle"
        : game.isCheck()
          ? "Échec"
          : game.turn() === "w" ? "Aux blancs de jouer" : "Aux noirs de jouer";
  const moveNumber = Math.floor(game.history().length / 2) + 1;
  const isFullscreen = fullscreenMode !== null;

  return (
    <section
      ref={gameCardRef}
      className={`game-card glass-card ${isFullscreen ? "is-fullscreen" : ""}`}
      role={fullscreenMode === "fallback" ? "dialog" : undefined}
      aria-labelledby="board-heading"
      aria-modal={fullscreenMode === "fallback" || undefined}
      onKeyDown={handleBoardKeyDown}
    >
      <div className="game-card-head">
        <div>
          <div className="eyebrow"><span className="live-dot" /> {activePuzzle ? "DÉFI DU JOUR" : "PARTIE D’ENTRAÎNEMENT"}</div>
          <h2 id="board-heading">{activePuzzle ? "Mat en un coup." : "Une partie, à votre rythme."}</h2>
        </div>
        <div className="game-card-head-actions">
          {activePuzzle && <button type="button" className="exit-puzzle-button" onClick={exitPuzzle}>Quitter le défi</button>}
          <button
            ref={fullscreenButtonRef}
            type="button"
            className="fullscreen-button"
            onClick={() => { void toggleFullscreen(); }}
            aria-label={isFullscreen ? "Quitter le plein écran" : "Passer l’échiquier en plein écran"}
            aria-pressed={isFullscreen}
            title={isFullscreen ? "Quitter le plein écran" : "Plein écran"}
          >
            {isFullscreen ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}
            <span>{isFullscreen ? "Quitter le plein écran" : "Plein écran"}</span>
          </button>
        </div>
      </div>

      <div className="player-strip opponent-strip">
        <div className="player-identity">
          <div className="avatar avatar-opponent">N</div>
          <div><strong>Camp noir</strong><span>Entraînement local · aucun adversaire</span></div>
        </div>
        <div className={`clock dark-clock ${game.turn() === "b" ? "clock-active" : ""}`} role="timer" aria-label={`Temps des noirs ${formatTime(blackSeconds)}`}>{formatTime(blackSeconds)}</div>
      </div>

      <div className="board-wrap">
        <div className="rank-labels" aria-hidden="true">{[8,7,6,5,4,3,2,1].map((rank) => <span key={rank}>{rank}</span>)}</div>
        <div className="board" role="grid" aria-label={activePuzzle ? "Échiquier du défi du jour" : "Échiquier d’entraînement"} aria-describedby="board-keyboard-help board-demo-disclosure" aria-rowcount={8} aria-colcount={8}>
          {game.board().map((row, rowIndex) => (
            <div className="board-row" role="row" key={`rank-${8 - rowIndex}`}>
              {row.map((piece, columnIndex) => {
                const square = `${String.fromCharCode(97 + columnIndex)}${8 - rowIndex}` as Square;
                const isPremoveSource = premoveSource === square || pendingPremove?.from === square;
                const isPremoveTarget = pendingPremove?.to === square;
                const highlighted = selected === square || lastMove?.from === square || lastMove?.to === square;
                const isTarget = possibleMoves.includes(square);
                const light = (rowIndex + columnIndex) % 2 === 1;
                const pieceName = piece ? `${piece.color === "w" ? "blanc" : "noir"} ${piece.type === "p" ? "pion" : piece.type === "n" ? "cavalier" : piece.type === "b" ? "fou" : piece.type === "r" ? "tour" : piece.type === "q" ? "dame" : "roi"}` : "case vide";
                return (
                  <button
                    key={square}
                    ref={(node) => { if (node) squareRefs.current.set(square, node); else squareRefs.current.delete(square); }}
                    type="button"
                    role="gridcell"
                    tabIndex={focusedSquare === square ? 0 : -1}
                    className={`square ${light ? "square-light" : "square-dark"} ${highlighted ? "square-highlight" : ""} ${isTarget ? "square-target" : ""} ${isPremoveSource ? "premove-source" : ""} ${isPremoveTarget ? "premove-target" : ""}`}
                    onClick={() => moveTo(square)}
                    onFocus={() => setFocusedSquare(square)}
                    onKeyDown={(event) => handleSquareKeyDown(event, square)}
                    aria-label={`${square}, ${pieceName}${isTarget ? ", coup légal" : ""}${selected === square ? ", sélectionnée" : ""}${isPremoveSource ? ", départ du prémouvement" : ""}${isPremoveTarget ? ", destination du prémouvement en attente" : ""}`}
                    aria-selected={selected === square}
                  >
                    {isTarget && <span className={piece ? "capture-ring" : "move-dot"} aria-hidden="true" />}
                    {piece && <ChessPiece type={piece.type} color={piece.color} />}
                    {columnIndex === 0 && <span className={`coord rank-coord ${light ? "coord-light" : "coord-dark"}`} aria-hidden="true">{8 - rowIndex}</span>}
                    {rowIndex === 7 && <span className={`coord file-coord ${light ? "coord-light" : "coord-dark"}`} aria-hidden="true">{String.fromCharCode(97 + columnIndex)}</span>}
                  </button>
                );
              })}
            </div>
          ))}
          {pendingPremove && <svg className="premove-arrow-layer" viewBox="0 0 8 8" preserveAspectRatio="none" aria-hidden="true">
            <defs><marker id="premove-arrow-head" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L5,2.5 L0,5 Z" className="premove-arrow-head" /></marker></defs>
            <path
              className="premove-arrow"
              d={`M ${pendingPremove.from.charCodeAt(0) - 96 - 0.5} ${8 - Number(pendingPremove.from[1]) + 0.5} L ${pendingPremove.to.charCodeAt(0) - 96 - 0.5} ${8 - Number(pendingPremove.to[1]) + 0.5}`}
              markerEnd="url(#premove-arrow-head)"
            />
          </svg>}
        </div>
        {promotionPending && <div className="promotion-options" role="group" aria-label="Choisir une pièce pour la promotion du pion">
          {([
            { piece: "q", name: "Dame" },
            { piece: "r", name: "Tour" },
            { piece: "b", name: "Fou" },
            { piece: "n", name: "Cavalier" },
          ] as const).map(({ piece, name }) => {
            return <button key={piece} ref={(node) => { promotionRefs.current[piece] = node; }} type="button" className="promotion-option" aria-label={`Promouvoir en ${name.toLowerCase()}`} onClick={() => choosePromotion(piece)}><ChessPiece type={piece} color={promotionPending.color} variant="promotion" /></button>;
          })}
          <button type="button" className="promotion-option" aria-label="Annuler la promotion" onClick={cancelPromotion} style={{ gridColumn: "1 / -1", width: "100%", minHeight: 36, fontSize: 12 }}>Annuler</button>
        </div>}
      </div>
      <div className="file-labels" aria-hidden="true">{["a","b","c","d","e","f","g","h"].map((file) => <span key={file}>{file}</span>)}</div>

      <div className="player-strip self-strip">
        <div className="player-identity">
          <div className="avatar avatar-self">V</div>
          <div><strong>Vous <span className="you-badge">BLANCS</span></strong><span>Partie locale · mode entraînement</span></div>
        </div>
        <div className={`clock light-clock ${game.turn() === "w" ? "clock-active" : ""}`} role="timer" aria-label={`Temps des blancs ${formatTime(whiteSeconds)}`}>{formatTime(whiteSeconds)}</div>
      </div>

      <div className="board-controls">
        <div className="move-status" role="status" aria-live="polite" aria-atomic="true">
          <span className="status-pip" />{stateLabel}<span className="move-index">· Coup {moveNumber}</span>
          {pendingPremove && <span className="premove-pending-label">Prémouvement en attente</span>}
          {premoveSource && <span className="premove-pending-label">Choisir la destination</span>}
          {activePuzzle && puzzleSolved && <span className="puzzle-xp-label">+{DAILY_PUZZLE_XP} XP local</span>}
        </div>
        <div className="control-actions">
          {(pendingPremove || premoveSource) && <button type="button" className="cancel-premove-button" onClick={cancelPremove}>Annuler</button>}
          <button className="icon-button control-button" onClick={() => setPaused((value) => !value)} aria-pressed={paused} aria-label={paused ? "Reprendre le chronomètre" : "Mettre en pause le chronomètre"} title={paused ? "Reprendre" : "Pause"}><Timer size={17} /></button>
          <button className="icon-button control-button" onClick={resetBoard} aria-label={activePuzzle ? "Recommencer le défi" : "Recommencer la partie"} title={activePuzzle ? "Recommencer le défi" : "Nouvelle partie"}><RotateCcw size={17} /></button>
          <span className="sound-status" role="img" aria-label={soundOn ? "Sons activés" : "Sons désactivés"}>{soundOn ? <Volume2 size={16} aria-hidden="true" /> : <Volume2 size={16} className="muted-icon" aria-hidden="true" />}</span>
        </div>
      </div>
      <p id="board-keyboard-help" className="sr-only">Tab pour entrer sur l’échiquier, flèches pour déplacer le focus, Entrée ou Espace pour sélectionner une pièce puis sa destination. Échap annule une sélection ou un prémouvement et sort du plein écran. Pendant le tour noir, sélectionnez une pièce blanche puis une destination pour préparer un prémouvement; il ne sera exécuté que s’il est légal après le coup noir. Début et Fin vont au bord de la rangée; Ctrl+Début et Ctrl+Fin vont aux coins.</p>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{boardAnnouncement}</p>
      <p id="board-demo-disclosure" className="board-note">Les coups légaux sont validés localement. Aucun adversaire ni fonds réel n’est connecté.</p>
    </section>
  );
}

const openChallenges = [
  { name: "LunaRook", rating: "1 392", format: "3 + 2", tag: "BLITZ", initial: "L", color: "lavender" },
  { name: "AtlasKnight", rating: "1 517", format: "5 + 0", tag: "RAPIDE", initial: "A", color: "blue" },
  { name: "MiraZen", rating: "1 428", format: "3 + 0", tag: "BLITZ", initial: "M", color: "coral" },
];

export default function Home() {
  const [activeTab, setActiveTab] = useState<Tab>("Jouer");
  const [activeFormat, setActiveFormat] = useState("Blitz");
  const [dailyDateKey, setDailyDateKey] = useState("");
  const [dailyPuzzles, setDailyPuzzles] = useState<DailyPuzzle[]>([]);
  const [dailyProgress, setDailyProgress] = useState<DailyProgress>({ startedIds: [], solvedIds: [], xp: 0 });
  const [puzzleLaunch, setPuzzleLaunch] = useState<{ puzzle: DailyPuzzle; dateKey: string; token: number } | null>(null);
  const [stake, setStake] = useState("5");
  const [platformFeeBps, setPlatformFeeBps] = useState(150);
  const [modalOpen, setModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const { enabled: soundOn, setEnabled: setSoundOn, volume, setVolume } = useSounds();
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState("");
  const createButtonRef = useRef<HTMLButtonElement>(null);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const mainContentRef = useRef<HTMLElement>(null);
  const formatSelectRef = useRef<HTMLSelectElement>(null);
  const createDialogRef = useRef<HTMLElement>(null);
  const modalWasOpenRef = useRef(false);
  const dailyProgressKeyRef = useRef("");
  const puzzleLaunchTokenRef = useRef(0);
  const wagerQuote = useMemo(() => quoteEqualStake(stake, platformFeeBps), [stake, platformFeeBps]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 850px)");
    const updateViewport = () => setIsMobileViewport(media.matches);
    updateViewport();
    media.addEventListener("change", updateViewport);
    return () => media.removeEventListener("change", updateViewport);
  }, []);

  useEffect(() => {
    const loadProgressForToday = () => {
      const dateKey = dailyPuzzleDateKey();
      const dayPuzzles = puzzlesForDate(dateKey);
      let playerId: string | null = null;
      try {
        playerId = window.localStorage.getItem("cryptum:local-player-id");
      } catch {
        // Keep the daily demo usable without persistent browser storage.
      }
      if (!playerId) {
        playerId = typeof window.crypto?.randomUUID === "function"
          ? window.crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
        try {
          window.localStorage.setItem("cryptum:local-player-id", playerId);
        } catch {
          // The ephemeral identifier is enough for the current demo session.
        }
      }
      const progressKey = `cryptum:daily-puzzles:${playerId}:${dateKey}`;
      dailyProgressKeyRef.current = progressKey;
      let progress: DailyProgress = { startedIds: [], solvedIds: [], xp: 0 };
      try {
        const stored = window.localStorage.getItem(progressKey);
        if (stored) {
          const parsed = JSON.parse(stored) as Partial<DailyProgress>;
          if (Array.isArray(parsed.startedIds) && Array.isArray(parsed.solvedIds) && typeof parsed.xp === "number") {
            const validIds = new Set(dayPuzzles.map((puzzle) => puzzle.id));
            const startedIds = [...new Set(parsed.startedIds.filter((id): id is string => typeof id === "string" && validIds.has(id)))].slice(0, DAILY_PUZZLE_LIMIT);
            const solvedIds = [...new Set(parsed.solvedIds.filter((id): id is string => typeof id === "string" && validIds.has(id) && startedIds.includes(id)))].slice(0, DAILY_PUZZLE_LIMIT);
            progress = {
              startedIds,
              solvedIds,
              xp: solvedIds.length * DAILY_PUZZLE_XP,
            };
          }
        }
      } catch {
        // A damaged or unavailable local save starts a fresh demo progress record.
      }
      setDailyDateKey(dateKey);
      setDailyPuzzles(dayPuzzles);
      setDailyProgress(progress);
    };

    loadProgressForToday();
    const refreshAtDateChange = window.setInterval(() => {
      if (dailyPuzzleDateKey() !== dailyDateKey) loadProgressForToday();
    }, 60_000);
    return () => window.clearInterval(refreshAtDateChange);
  }, [dailyDateKey]);

  useEffect(() => {
    if (!modalOpen) return;
    let cancelled = false;
    fetch("/api/matches/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stake }),
    }).then(async (response) => {
      if (!response.ok) return;
      const data = await response.json() as { feeBps?: number };
      if (!cancelled && typeof data.feeBps === "number" && Number.isInteger(data.feeBps)) setPlatformFeeBps(data.feeBps);
    }).catch(() => { /* Keep the visible, confirmed 1.5% demo default if the quote API is unavailable. */ });
    return () => { cancelled = true; };
  }, [modalOpen, stake]);

  useEffect(() => {
    if (modalOpen) {
      modalWasOpenRef.current = true;
      const frame = window.requestAnimationFrame(() => formatSelectRef.current?.focus());
      return () => window.cancelAnimationFrame(frame);
    }
    if (modalWasOpenRef.current) {
      modalWasOpenRef.current = false;
      window.requestAnimationFrame(() => createButtonRef.current?.focus());
    }
  }, [modalOpen]);

  function handleModalKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      setModalOpen(false);
      return;
    }
    if (event.key !== "Tab") return;

    const dialog = createDialogRef.current;
    if (!dialog) return;
    const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), select:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    )).filter((element) => element.getAttribute("aria-hidden") !== "true");
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
      event.preventDefault();
      first.focus();
    }
  }

  function showNotice(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3500);
  }

  function simulateMatchmaking() {
    setSearching(true);
    window.setTimeout(() => {
      setSearching(false);
      showNotice("Mode démo : matchmaking simulé, aucune partie en ligne n’a été créée.");
    }, 1400);
  }

  function startDailyPuzzle() {
    if (!dailyPuzzles.length) return;
    const puzzle = dailyPuzzles.find((item) => dailyProgress.startedIds.includes(item.id) && !dailyProgress.solvedIds.includes(item.id))
      ?? dailyPuzzles.find((item) => !dailyProgress.startedIds.includes(item.id));
    if (!puzzle) return;

    if (!dailyProgress.startedIds.includes(puzzle.id)) {
      const nextProgress = { ...dailyProgress, startedIds: [...dailyProgress.startedIds, puzzle.id] };
      setDailyProgress(nextProgress);
      try {
        if (dailyProgressKeyRef.current) window.localStorage.setItem(dailyProgressKeyRef.current, JSON.stringify(nextProgress));
      } catch {
        // Progress remains available for the current demo session if local storage is unavailable.
      }
    }
    puzzleLaunchTokenRef.current += 1;
    setPuzzleLaunch({ puzzle, dateKey: dailyDateKey, token: puzzleLaunchTokenRef.current });
  }

  function recordDailyPuzzleSolved(puzzleId: string, puzzleDateKey: string) {
    if (puzzleDateKey !== dailyDateKey || !dailyPuzzles.some((puzzle) => puzzle.id === puzzleId)) return;
    setDailyProgress((current) => {
      if (!current.startedIds.includes(puzzleId) || current.solvedIds.includes(puzzleId) || current.solvedIds.length >= DAILY_PUZZLE_LIMIT) return current;
      const nextProgress = {
        ...current,
        solvedIds: [...current.solvedIds, puzzleId],
        xp: current.xp + DAILY_PUZZLE_XP,
      };
      try {
        if (dailyProgressKeyRef.current) window.localStorage.setItem(dailyProgressKeyRef.current, JSON.stringify(nextProgress));
      } catch {
        // The reward is demo-only; keep the current in-memory result when storage is unavailable.
      }
      return nextProgress;
    });
  }

  const dailySolvedCount = Math.min(DAILY_PUZZLE_LIMIT, dailyProgress.solvedIds.length);
  const dailyStartedCount = Math.min(DAILY_PUZZLE_LIMIT, dailyProgress.startedIds.length);
  const nextDailyPuzzle = dailyPuzzles.find((puzzle) => dailyProgress.startedIds.includes(puzzle.id) && !dailyProgress.solvedIds.includes(puzzle.id))
    ?? dailyPuzzles.find((puzzle) => !dailyProgress.startedIds.includes(puzzle.id));
  const nextDailyPuzzleNumber = nextDailyPuzzle ? dailyPuzzles.findIndex((puzzle) => puzzle.id === nextDailyPuzzle.id) + 1 : 0;

  const tabs: { label: Tab; icon: typeof Swords }[] = [
    { label: "Jouer", icon: Swords },
    { label: "Tournois", icon: Trophy },
    { label: "Classement", icon: BarChart3 },
    { label: "Profil", icon: Users },
  ];

  return (
    <main className="app-shell">
      <div className="ambient ambient-one" aria-hidden="true" />
      <div className="ambient ambient-two" aria-hidden="true" />
      <header className="topbar" aria-hidden={modalOpen || undefined} inert={modalOpen || undefined}>
        <button ref={mobileMenuButtonRef} type="button" className="mobile-menu icon-button" aria-label={mobileMenuOpen ? "Fermer le menu" : "Ouvrir le menu"} aria-expanded={mobileMenuOpen} aria-controls="primary-navigation" onClick={() => setMobileMenuOpen((value) => !value)}><Menu size={20} aria-hidden="true" /></button>
        <a href="#main" className="brand" aria-label="Cryptum Chess, accueil">
          <span className="brand-mark"><Image src="/brand/cryptum-mark.png" alt="" width={40} height={34} priority /></span>
          <span className="brand-word">CRYPTUM<span>CHESS</span></span>
        </a>
        <div className="topbar-center"><span className="mode-label"><span className="mode-dot" /> BAC À SABLE</span><span className="topbar-separator" /> <span>Échecs classiques</span></div>
        <div className="topbar-actions">
          <button className="help-button icon-button" aria-label="Aide" title="Aide" onClick={() => showNotice("Aide : sélectionnez une pièce, puis une case légale. Les actions financières sont désactivées en démo.")}><CircleHelp size={19} /></button>
          <WalletGate />
        </div>
      </header>

      <ParallaxLanding onExplore={() => {
        setActiveTab("Jouer");
        setMobileMenuOpen(false);
        const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
        mainContentRef.current?.scrollIntoView({ behavior, block: "start" });
        window.requestAnimationFrame(() => mainContentRef.current?.focus({ preventScroll: true }));
      }} />

      <div id="arena" className={`layout ${mobileMenuOpen ? "menu-open" : ""}`} aria-hidden={modalOpen || undefined} inert={modalOpen || undefined} onKeyDown={(event) => {
        if (event.key === "Escape" && mobileMenuOpen) {
          event.preventDefault();
          setMobileMenuOpen(false);
          window.requestAnimationFrame(() => mobileMenuButtonRef.current?.focus());
        }
      }}>
        <aside className="sidebar" id="primary-navigation" aria-label="Navigation principale" aria-hidden={isMobileViewport && !mobileMenuOpen || undefined} inert={isMobileViewport && !mobileMenuOpen || undefined}>
          <div className="side-label">ESPACE DE JEU</div>
          <nav className="side-nav">
            {tabs.map(({ label, icon: Icon }) => (
              <button key={label} className={`nav-item ${activeTab === label ? "nav-active" : ""}`} onClick={() => {
                setActiveTab(label);
                setMobileMenuOpen(false);
                if (isMobileViewport) window.requestAnimationFrame(() => mainContentRef.current?.focus());
              }} aria-current={activeTab === label ? "page" : undefined}>
                <Icon size={18} strokeWidth={activeTab === label ? 2.2 : 1.8} /><span>{label}</span>
              </button>
            ))}
          </nav>
          <div className="side-separator" />
          <div className="side-label">VOTRE PROGRESSION</div>
          <div className="elo-card">
          <div className="elo-card-top"><span className="elo-icon"><Crown size={15} /></span><span>ÉLO DÉMO</span><ArrowRight size={14} /></div>
            <div className="elo-value">1 216 <span className="elo-trend">+18</span></div>
            <div className="elo-progress"><span /></div>
            <div className="elo-caption"><span>Exemple local</span><span>Profil non connecté</span></div>
          </div>
          <div className="sidebar-bottom">
            <button className="nav-item" onClick={() => showNotice("Les paramètres du compte seront disponibles après inscription.")}><Settings size={18} /><span>Paramètres</span></button>
            <div className="secure-note"><ShieldCheck size={16} /><span>Mode bac à sable<br /><b>Aucun fonds en jeu</b></span></div>
          </div>
        </aside>

        <section ref={mainContentRef} className="main-content" id="main" tabIndex={-1}>
          <div className="welcome-row">
            <div>
              <div className="eyebrow welcome-eyebrow"><Sparkles size={14} /> LA STRATÉGIE PREND PLACE</div>
              <h1>{activeTab === "Jouer" ? <>L’échiquier<br className="mobile-break" /> vous attend<span>.</span></> : <>{activeTab}<span>.</span></>}</h1>
              <p className="welcome-copy">Le jeu d’abord. Chaque coup compte.</p>
            </div>
            <button className="search-button" aria-label="Rechercher un joueur" onClick={() => showNotice("La recherche de joueurs sera activée quand le backend temps réel sera configuré.")}><Search size={17} /><span>Rechercher</span><kbd>⌘ K</kbd></button>
          </div>

          {activeTab === "Jouer" ? <>
            <div className="play-toolbar">
            <div className="format-tabs" role="group" aria-label="Format de partie">
              {[{ name: "Bullet", time: "1 min", icon: Zap }, { name: "Blitz", time: "3 min", icon: Flame }, { name: "Rapide", time: "10 min", icon: Clock3 }].map(({ name, time, icon: Icon }) => (
                  <button key={name} type="button" aria-pressed={activeFormat === name} title={`Choisir ${name} (${time}) et redémarrer le plateau d’entraînement`} className={`format-tab ${activeFormat === name ? "format-active" : ""}`} onClick={() => setActiveFormat(name)}><Icon size={15} /><span>{name}</span><small>{time}</small></button>
              ))}
            </div>
              <button ref={createButtonRef} type="button" className="create-button" aria-label="Créer une partie" title="Créer une partie" aria-haspopup="dialog" aria-expanded={modalOpen} aria-controls={modalOpen ? "create-match-dialog" : undefined} onClick={() => setModalOpen(true)}><Plus size={17} aria-hidden="true" /><span>Créer une partie</span></button>
            </div>

            <div className="play-grid">
              <ChessBoard
                key={activeFormat}
                initialSeconds={formatSeconds[activeFormat] ?? 180}
                puzzleLaunch={puzzleLaunch}
                onPuzzleSolved={recordDailyPuzzleSolved}
              />
              <aside className="right-rail" aria-label="Informations de l’arène">
                <div className="quick-card glass-card">
                  <div className="quick-top"><div className="quick-icon"><Zap size={18} fill="currentColor" /></div><div><div className="eyebrow">TROUVEZ VOTRE MATCH</div><h3>Prêt pour un duel ?</h3></div></div>
                  <p>Le matchmaking en ligne n’est pas connecté. Vous pouvez tester le parcours en mode démo.</p>
                  <button className="primary-button" onClick={simulateMatchmaking} disabled={searching}>{searching ? <><span className="spinner" />Simulation en cours…</> : <>Tester la recherche <ArrowRight size={16} /></>}</button>
                  <div className="quick-foot"><span><ShieldCheck size={13} /> Simulation locale</span><span>Aucun match en ligne</span></div>
                </div>

                <div className="pool-card glass-card">
                  <div className="pool-head"><div><div className="eyebrow">ARÈNE CRYPTUM</div><h3>Le jeu, sans détour.</h3></div><div className="pool-symbol"><Swords size={18} /></div></div>
                  <div className="pool-stats"><div><span>Matchs en ligne</span><strong>—</strong></div><div><span>Mises actives</span><strong>0 <small>USDC</small></strong></div></div>
                  <div className="disabled-note"><ShieldCheck size={15} /><span>Wallets et fonds réels désactivés<br /><b>Environnement de démonstration</b></span></div>
                </div>

                <div className="challenge-panel glass-card">
                  <div className="panel-heading"><div><div className="eyebrow">EXEMPLES LOCAUX</div><h3>Défis fictifs</h3></div><button className="text-button" onClick={() => showNotice("Ces profils sont des exemples locaux : aucun lobby ni adversaire n’est connecté.")}>À propos <CircleHelp size={14} /></button></div>
                  <div className="challenge-list">
                    {openChallenges.map((challenger) => <div className="challenge-row" key={challenger.name}>
                      <div className={`avatar challenge-avatar ${challenger.color}`}>{challenger.initial}</div>
                      <div className="challenge-person"><strong>{challenger.name}</strong><span>{challenger.rating} Élo · {challenger.format}</span></div>
                      <button className="join-button" aria-label={`Voir l’exemple de défi de ${challenger.name}`} onClick={() => showNotice("Défi de démonstration uniquement : aucun enjeu réel, aucun transfert USDC.")}><ArrowRight size={16} /></button>
                    </div>)}
                  </div>
                  <button className="browse-button" onClick={() => showNotice("Le lobby en direct sera activé une fois l’API et les contrôles antifraude configurés.")}>Parcourir le lobby <ArrowRight size={15} /></button>
                </div>

                <section className="daily-puzzle-card glass-card" aria-labelledby="daily-puzzle-heading">
                  <div className="daily-puzzle-head">
                    <div className="daily-icon"><Trophy size={17} aria-hidden="true" /></div>
                    <div className="daily-puzzle-title">
                      <h3 id="daily-puzzle-heading">Défi du jour</h3>
                      <span>{dailyDateKey ? new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${dailyDateKey}T00:00:00Z`)) : "Préparation du défi…"}</span>
                    </div>
                    <span className={`daily-puzzle-count ${dailySolvedCount === DAILY_PUZZLE_LIMIT ? "is-complete" : ""}`} aria-live="polite">{dailySolvedCount}/{DAILY_PUZZLE_LIMIT} résolus</span>
                  </div>
                  <p className="daily-puzzle-description">Mat en un coup · jusqu’à trois positions classiques par jour en démo.</p>
                  <div className="daily-puzzle-progress" aria-label={`${dailySolvedCount} défis résolus sur ${DAILY_PUZZLE_LIMIT}`}>
                    {Array.from({ length: DAILY_PUZZLE_LIMIT }, (_, index) => <span key={index} className={index < dailySolvedCount ? "is-filled" : ""} />)}
                  </div>
                  <div className="daily-puzzle-reward"><span>{dailyProgress.xp} XP locaux aujourd’hui</span><span>{DAILY_PUZZLE_XP} XP par solution</span></div>
                  <button className="daily-puzzle-action" type="button" onClick={startDailyPuzzle} disabled={!dailyDateKey || !nextDailyPuzzle} aria-describedby="daily-puzzle-disclosure">
                    {nextDailyPuzzle
                      ? `${dailyProgress.startedIds.includes(nextDailyPuzzle.id) ? "Reprendre" : "Jouer"} le défi ${nextDailyPuzzleNumber}/${DAILY_PUZZLE_LIMIT}`
                      : "Les trois défis sont résolus"}
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                  <p id="daily-puzzle-disclosure" className="daily-puzzle-disclosure">Démo uniquement : le compteur et les XP sont stockés localement. Le quota n’est pas fiable par compte ni sécurisé côté serveur; aucun jeton, USDC, mise ou transfert.</p>
                  <span className="sr-only" role="status" aria-live="polite">{dailySolvedCount === DAILY_PUZZLE_LIMIT ? "Les trois défis du jour sont résolus." : `${dailySolvedCount} défi${dailySolvedCount === 1 ? "" : "s"} résolu${dailySolvedCount === 1 ? "" : "s"} aujourd’hui.`}</span>
                </section>
              </aside>
            </div>
          </> : <div className="empty-view glass-card">
            <div className="empty-icon">{activeTab === "Tournois" ? <Trophy size={25} /> : activeTab === "Classement" ? <BarChart3 size={25} /> : <Users size={25} />}</div>
            <div className="eyebrow">ESPACE EN PRÉPARATION</div>
            <h2>{activeTab === "Tournois" ? "Les tournois arrivent." : activeTab === "Classement" ? "Le classement se prépare." : "Votre profil commence ici."}</h2>
            <p>Cette section sera reliée au backend et à l’historique des parties. Pour le moment, vous pouvez tester l’échiquier local.</p>
            <button className="primary-button compact-button" onClick={() => setActiveTab("Jouer")}>Retourner à l’échiquier <ArrowRight size={16} /></button>
          </div>}

          <footer className="main-footer"><span>© 2026 Cryptum Arena</span><div><button onClick={() => showNotice("Les conditions de jeu seront publiées avant toute ouverture au public.")}>Conditions</button><button onClick={() => showNotice("Politique de confidentialité en préparation.")}>Confidentialité</button><span className="footer-status"><span className="status-dot" /> Système démo</span></div></footer>
        </section>
      </div>

      <div className="sound-controls" role="group" aria-label="Réglages audio" aria-hidden={modalOpen || undefined} inert={modalOpen || undefined}>
        <button className="sound-toggle" data-sound-ignore-ui="true" onClick={() => setSoundOn(!soundOn)} aria-pressed={soundOn} aria-label={soundOn ? "Désactiver les sons du jeu" : "Activer et tester les sons du jeu"} title={soundOn ? "Désactiver les sons" : "Activer les sons et écouter un test"}><Volume2 size={16} /><span>{soundOn ? "Sons activés" : "Tester le son"}</span></button>
        <label className="sound-volume-label">
          <span className="sr-only">Volume des sons</span>
          <input className="sound-volume" type="range" min="0" max="1" step="0.05" value={volume} onChange={(event) => setVolume(Number(event.target.value))} aria-label="Volume des sons" />
        </label>
      </div>

      {modalOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModalOpen(false); }}>
        <section ref={createDialogRef} id="create-match-dialog" className="create-modal glass-card" role="dialog" aria-modal="true" aria-labelledby="create-heading" onKeyDown={handleModalKeyDown}>
          <button type="button" className="modal-close icon-button" onClick={() => setModalOpen(false)} aria-label="Fermer la fenêtre de création de partie"><X size={19} aria-hidden="true" /></button>
          <div className="modal-emblem"><Swords size={22} /></div>
          <div className="eyebrow">NOUVEAU DÉFI</div>
          <h2 id="create-heading">Créez votre partie</h2>
          <p>Les deux joueurs engagent la même mise. Le gagnant reçoit le pot, moins {wagerQuote.feePercent} % de frais de plateforme.</p>
          <label className="field-label" htmlFor="match-format">Format de jeu</label>
          <div className="select-wrap"><select ref={formatSelectRef} id="match-format" value={activeFormat} onChange={(event) => setActiveFormat(event.target.value)}><option>Bullet</option><option>Blitz</option><option>Rapide</option></select><ChevronDown size={16} aria-hidden="true" /></div>
          <label className="field-label stake-label" htmlFor="stake-size">Mise par joueur</label>
          <div className="select-wrap"><select id="stake-size" value={stake} onChange={(event) => setStake(event.target.value)}><option value="1">1 USDC</option><option value="5">5 USDC</option><option value="10">10 USDC</option><option value="25">25 USDC</option></select><ChevronDown size={16} /></div>
          <div className="stake-summary"><div><span>Pot total</span><strong>{wagerQuote.totalPotUsdc} USDC</strong></div><div><span>Frais · {wagerQuote.feePercent} %</span><strong>−{wagerQuote.platformFeeUsdc} USDC</strong></div><div className="net-payout"><span>Gain net du gagnant</span><strong>{wagerQuote.winnerPayoutUsdc} USDC</strong></div></div>
          <div className="stake-preview"><div className="stake-icon"><ShieldCheck size={17} /></div><div><strong>Flux réel non connecté</strong><span>Montants affichés à titre de prévisualisation</span></div></div>
          <button className="primary-button modal-submit" onClick={() => { setModalOpen(false); showNotice("Prévisualisation calculée. Aucun wallet, match réel ou transfert USDC n’est connecté."); }}>Prévisualiser le défi <ArrowRight size={16} /></button>
          <div className="modal-foot"><Check size={14} /> Aucun contrat Cryptum déployé n’est configuré ici.</div>
        </section>
      </div>}

      {notice && <div className="toast" role="status"><ShieldCheck size={17} /><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Fermer le message"><X size={15} /></button></div>}
    </main>
  );
}
