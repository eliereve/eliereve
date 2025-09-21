import React, { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { RotateCcw, FlipHorizontal2, Copy, Cpu, UserRound, Swords, Undo2 } from "lucide-react";
import { Chess } from "chess.js";

// --- Constantes et utilitaires ---
// Dictionnaire pour afficher les pièces avec leurs symboles Unicode
const PIECE_UNICODE = {
  p: "♟", r: "♜", n: "♞", b: "♝", q: "♛", k: "♚",
  P: "♙", R: "♖", N: "♘", B: "♗", Q: "♕", K: "♔",
};

// Noms des colonnes (files) et des rangées (ranks)
const FILES = ["a","b","c","d","e","f","g","h"];
const RANKS = ["1","2","3","4","5","6","7","8"];

// Fonction pour déterminer la couleur d’une case (noire ou blanche)
function squareColor(fileIndex, rankIndex) {
  // La case a1 est foncée, on alterne ensuite
  const isDark = (fileIndex + rankIndex) % 2 === 0;
  return isDark ? "bg-emerald-900" : "bg-emerald-200";
}

// Conversion indices -> case (ex: 0,0 -> a1)
function toSquare(fileIndex, rankIndex) {
  return `${FILES[fileIndex]}${RANKS[rankIndex]}`;
}

// Conversion case -> indices (non utilisée mais utile si vous étendez le code)
function fromSquare(square) {
  return { file: FILES.indexOf(square[0]), rank: RANKS.indexOf(square[1]) };
}

// --- Intelligence artificielle basique ---
// Valeur en points des pièces (selon la convention courante)
const pieceVals = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

// Évaluation grossière du plateau (somme des pièces et mobilité)
function evaluateBoard(chess) {
  const board = chess.board();
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r][f];
      if (!p) continue;
      const val = pieceVals[p.type] || 0;
      score += p.color === "w" ? val : -val; // Blanc positif, Noir négatif
    }
  }
  // Petit bonus pour la mobilité (nombre de coups disponibles)
  const mobility = chess.moves().length;
  score += (chess.turn() === "w" ? 1 : -1) * Math.min(10, mobility);
  return score;
}

// Copie d’un objet Chess pour simulations
function clone(ch) {
  const c = new Chess(ch.fen());
  return c;
}

// Calcul du meilleur coup par recherche minimax
function bestMove(chess, depth) {
  const maximizing = chess.turn() === "w"; // Si c’est les Blancs, on maximise
  let best = null;
  let bestScore = maximizing ? -Infinity : Infinity;

  const moves = chess.moves({ verbose: true });
  // Tri: on met les captures en premier
  moves.sort((a,b) => (b.flags.includes("c") ? 1:0) - (a.flags.includes("c") ? 1:0));

  for (const m of moves) {
    const c2 = clone(chess);
    c2.move(m);
    const score = minimax(c2, depth - 1, -Infinity, Infinity, !maximizing);
    if (maximizing ? score > bestScore : score < bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

// Fonction récursive minimax avec élagage alpha-bêta
function minimax(chess, depth, alpha, beta, minimizing) {
  if (depth === 0 || chess.isGameOver()) return evaluateBoard(chess);
  const moves = chess.moves({ verbose: true });
  // Tri: captures d’abord
  moves.sort((a,b) => (b.flags.includes("c") ? 1:0) - (a.flags.includes("c") ? 1:0));

  if (!minimizing) { // Maximisation
    let value = -Infinity;
    for (const m of moves) {
      const c2 = clone(chess);
      c2.move(m);
      value = Math.max(value, minimax(c2, depth - 1, alpha, beta, true));
      alpha = Math.max(alpha, value);
      if (alpha >= beta) break; // Coupure beta
    }
    return value;
  } else { // Minimisation
    let value = Infinity;
    for (const m of moves) {
      const c2 = clone(chess);
      c2.move(m);
      value = Math.min(value, minimax(c2, depth - 1, alpha, beta, false));
      beta = Math.min(beta, value);
      if (alpha >= beta) break; // Coupure alpha
    }
    return value;
  }
}

// --- Composant principal ---
export default function ChessGame() {
  // État du jeu
  const [chess, setChess] = useState(() => new Chess());
  const [selected, setSelected] = useState(null); // case sélectionnée
  const [legal, setLegal] = useState([]); // coups légaux depuis la sélection
  const [orientation, setOrientation] = useState("white"); // côté affiché en bas
  const [mode, setMode] = useState("human"); // humain ou IA
  const [aiDepth, setAiDepth] = useState(2); // profondeur IA
  const [fenInput, setFenInput] = useState(""); // champ texte pour charger une position

  // Texte affichant l’état de la partie (mat, pat, nulle…)
  const gameOverStatus = useMemo(() => {
    if (!chess) return "";
    if (chess.isCheckmate()) return "Échec et mat";
    if (chess.isStalemate()) return "Pat";
    if (chess.isThreefoldRepetition()) return "Nulle par répétition";
    if (chess.isInsufficientMaterial()) return "Nulle (matériel insuffisant)";
    if (chess.isDraw()) return "Nulle";
    if (chess.inCheck()) return "Échec";
    return "";
  }, [chess]);

  // Effet: si on joue contre l’IA, l’ordinateur joue quand c’est son tour
  useEffect(() => {
    if (mode === "ai" && !chess.isGameOver()) {
      const turnIsWhite = chess.turn() === "w";
      const aiIsWhite = false; // Ici: l’IA joue toujours Noir
      if (turnIsWhite === aiIsWhite) {
        // On attend un peu pour fluidité
        const id = setTimeout(() => {
          const move = bestMove(chess, aiDepth) || chess.moves({ verbose: true })[0];
          if (move) {
            const c2 = clone(chess);
            c2.move(move);
            setChess(c2);
            setSelected(null);
            setLegal([]);
          }
        }, 200);
        return () => clearTimeout(id);
      }
    }
  }, [chess, mode, aiDepth]);

  // Tests rapides (affichés en console) pour vérifier le moteur/IA
  useEffect(() => {
    // Ces tests ne modifient pas l’état du composant
    const results = [];
    try {
      const t = new Chess();
      results.push({ name: "FEN initiale", ok: /w KQkq - 0 1$/.test(t.fen()) });
      const m1 = t.move("e4"); // coup SAN sur la position initiale
      results.push({ name: "Coup SAN e4", ok: !!m1 });
      const bm = bestMove(t, 1);
      results.push({ name: "bestMove retourne un coup", ok: !!bm && bm.from && bm.to });
      const score = minimax(t, 1, -Infinity, Infinity, false);
      results.push({ name: "minimax retourne un nombre", ok: typeof score === "number" });
    } catch (e) {
      results.push({ name: "Exception tests", ok: false, err: String(e) });
    }
    // eslint-disable-next-line no-console
    console.log("[Tests ChessGame]", results);
  }, []);

  // Conversion indices UI -> case réelle selon orientation du plateau
  function uiToSquare(fileIndex, rankIndex) {
    const isWhite = orientation === "white";
    const file = isWhite ? fileIndex : 7 - fileIndex;
    const rank = isWhite ? 7 - rankIndex : rankIndex;
    return toSquare(file, rank);
  }

  // Clic sur une case
  function onSquareClick(fileIndex, rankIndex) {
    const sq = uiToSquare(fileIndex, rankIndex);
    const piece = chess.get(sq);
    if (selected) {
      // Essayer de jouer un coup
      const mv = legal.find(m => m.to === sq);
      if (mv) {
        const c2 = clone(chess);
        const promotionNeeded = mv.flags.includes("p") && (mv.piece === "p");
        // Promotion automatique en dame
        c2.move({ from: selected, to: sq, promotion: promotionNeeded ? "q" : undefined });
        setChess(c2);
        setSelected(null);
        setLegal([]);
        return;
      }
      // Si clic sur une autre pièce du joueur courant
      if (piece && ((chess.turn() === "w" && piece.color === "w") || (chess.turn() === "b" && piece.color === "b"))) {
        const lm = chess.moves({ square: sq, verbose: true });
        setSelected(sq);
        setLegal(lm);
        return;
      }
      // Sinon, on désélectionne
      setSelected(null);
      setLegal([]);
      return;
    }
    // Pas encore de sélection -> on sélectionne une pièce valide
    if (piece && ((chess.turn() === "w" && piece.color === "w") || (chess.turn() === "b" && piece.color === "b"))) {
      const lm = chess.moves({ square: sq, verbose: true });
      setSelected(sq);
      setLegal(lm);
    }
  }

  // Vérifie si une case est un coup légal de la pièce sélectionnée
  function isLegalTarget(uiF, uiR) {
    const sq = uiToSquare(uiF, uiR);
    return legal.some(m => m.to === sq);
  }

  // Vérifie si la case est celle sélectionnée
  function isSelected(uiF, uiR) {
    const sq = uiToSquare(uiF, uiR);
    return selected === sq;
  }

  // Récupère la pièce sur une case (selon l’orientation)
  function pieceAtUI(uiF, uiR) {
    const sq = uiToSquare(uiF, uiR);
    return chess.get(sq);
  }

  // Réinitialise la partie
  function resetGame() {
    setChess(new Chess());
    setSelected(null);
    setLegal([]);
  }

  // Annule le dernier coup
  function undoMove() {
    const c2 = clone(chess);
    c2.undo();
    setChess(c2);
    setSelected(null);
    setLegal([]);
  }

  // Copie dans le presse-papier
  function copy(text) {
    navigator.clipboard?.writeText(text);
  }

  // Charge une position FEN saisie dans l’input
  function loadFEN() {
    try {
      const c2 = new Chess(fenInput.trim());
      setChess(c2);
      setSelected(null);
      setLegal([]);
    } catch (e) {
      alert("FEN invalide");
    }
  }

  // --- Rendu JSX ---
  return (
    <TooltipProvider>
      <div className="w-full min-h-[100dvh] bg-gradient-to-b from-emerald-50 to-emerald-100 flex items-center justify-center p-4">
        <Card className="w-full max-w-5xl shadow-xl border-emerald-200">
          {/* En-tête */}
          <CardHeader className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <CardTitle className="text-2xl">Jeu d’échecs</CardTitle>
            <div className="flex flex-wrap gap-2 items-center">
              {/* Sélecteur de mode */}
              <Select value={mode} onValueChange={setMode}>
                <SelectTrigger className="w-[180px]"><SelectValue placeholder="Mode" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="human"><div className="flex items-center gap-2"><UserRound className="h-4 w-4"/>Deux joueurs</div></SelectItem>
                  <SelectItem value="ai"><div className="flex items-center gap-2"><Cpu className="h-4 w-4"/>Contre l’IA</div></SelectItem>
                </SelectContent>
              </Select>
              {/* Niveau de l’IA */}
              {mode === "ai" && (
                <Select value={String(aiDepth)} onValueChange={(v)=>setAiDepth(Number(v))}>
                  <SelectTrigger className="w-[140px]"><SelectValue placeholder="Niveau IA" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">IA: facile</SelectItem>
                    <SelectItem value="2">IA: moyen</SelectItem>
                    <SelectItem value="3">IA: difficile</SelectItem>
                  </SelectContent>
                </Select>
              )}
              {/* Boutons utilitaires */}
              <Button variant="secondary" onClick={()=>setOrientation(o=>o==="white"?"black":"white")}><FlipHorizontal2 className="h-4 w-4 mr-2"/>Flip</Button>
              <Button variant="secondary" onClick={undoMove}><Undo2 className="h-4 w-4 mr-2"/>Annuler</Button>
              <Button onClick={resetGame}><RotateCcw className="h-4 w-4 mr-2"/>Réinitialiser</Button>
            </div>
          </CardHeader>

          {/* Corps principal */}
          <CardContent>
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6">
              {/* Echiquier */}
              <div className="flex justify-center">
                <div className="select-none">
                  {/* Légendes colonnes */}
                  <div className="flex ml-8">
                    {Array.from({length:8}, (_,i)=> (
                      <div key={i} className="w-14 h-6 text-xs text-center text-emerald-700">
                        {orientation === "white" ? FILES[i] : FILES[7-i]}
                      </div>
                    ))}
                  </div>
                  <div className="flex">
                    {/* Légendes rangées */}
                    <div className="flex flex-col mr-2">
                      {Array.from({length:8}, (_,ri)=> (
                        <div key={ri} className="w-6 h-14 text-xs flex items-center justify-center text-emerald-700">
                          {orientation === "white" ? RANKS[7-ri] : RANKS[ri]}
                        </div>
                      ))}
                    </div>
                    {/* Grille 8x8 */}
                    <div className="grid grid-cols-8 grid-rows-8 rounded-2xl overflow-hidden shadow-lg border border-emerald-300">
                      {Array.from({length:8}, (_,ri)=> (
                        Array.from({length:8},(_,fi)=> {
                          const isSel = isSelected(fi,ri);
                          const isLegal = isLegalTarget(fi,ri);
                          const p = pieceAtUI(fi,ri);
                          return (
                            <div
                              key={`${ri}-${fi}`}
                              onClick={()=>onSquareClick(fi,ri)}
                              className={`w-14 h-14 flex items-center justify-center cursor-pointer ${squareColor(fi,ri)} relative hover:brightness-[1.05]`}
                            >
                              {/* surbrillance sélection */}
                              {isSel && <div className="absolute inset-0 ring-4 ring-yellow-400/80"/>}
                              {/* points sur les cases légales */}
                              {isLegal && <div className="absolute w-4 h-4 rounded-full bg-yellow-300/90"/>}
                              {/* pièce */}
                              {p && (
                                <span className={`text-3xl ${p.color === 'w' ? 'text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.6)]' : 'text-emerald-950'}`}>
                                  {PIECE_UNICODE[p.color === 'w' ? p.type.toUpperCase() : p.type]}
                                </span>
                              )}
                            </div>
                          );
                        })
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* PANNEAU LATÉRAL */}
              <div className="space-y-4">
                <Card className="border-emerald-200">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg">Statut</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <div className="text-sm text-emerald-900">Trait: <span className="font-semibold">{chess.turn()==='w'?'Blancs':'Noirs'}</span></div>
                    {gameOverStatus && (
                      <div className="text-base font-semibold text-emerald-700">{gameOverStatus}</div>
                    )}
                    {!gameOverStatus && chess.inCheck() && (
                      <div className="text-base font-semibold text-amber-600">Échec !</div>
                    )}
                    <div className="text-xs text-emerald-700">FEN: <span className="break-all">{chess.fen()}</span></div>
                    <div className="flex gap-2 pt-2">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button size="sm" variant="secondary" onClick={()=>copy(chess.fen())}><Copy className="h-4 w-4 mr-2"/>Copier FEN</Button>
                        </TooltipTrigger>
                        <TooltipContent>Copier la position</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button size="sm" variant="secondary" onClick={()=>copy(chess.pgn())}><Copy className="h-4 w-4 mr-2"/>Copier PGN</Button>
                        </TooltipTrigger>
                        <TooltipContent>Copier les coups</TooltipContent>
                      </Tooltip>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-emerald-200">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg">Charger une position (FEN)</CardTitle>
                  </CardHeader>
                  <CardContent className="flex gap-2">
                    <Input placeholder="FEN…" value={fenInput} onChange={(e)=>setFenInput(e.target.value)} />
                    <Button onClick={loadFEN}><Swords className="h-4 w-4 mr-2"/>Charger</Button>
                  </CardContent>
                </Card>

                <Card className="border-emerald-200">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg">Historique (PGN)</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-sm p-2 rounded-md bg-emerald-50 border border-emerald-200 max-h-64 overflow-auto whitespace-pre-wrap">
                      {chess.pgn() || "—"}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </TooltipProvider>
  );
}
