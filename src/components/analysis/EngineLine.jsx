import React, { useMemo } from 'react';
import { useGameDerivedState } from '../../hooks/stores/useGameStore';
import { Chess } from 'cm-chess';

// Häufige erste Eröffnungszüge, damit z. B. 1. e4 / 1. d4 / 1. Nf3 direkt als Book erkannt werden
const BOOK_OPENING_MOVES = new Set([
    'e2e4', 'd2d4', 'c2c4', 'g1f3', 'b1c3', 'g2g3', 'b2b3', 'f2f4',
    'e7e5', 'c7c5', 'e7e6', 'c7c6', 'd7d5', 'g8f6', 'd7d6', 'g7g6', 'b8c6',
]);

const uciMovesToSan = (initialFen, uciMoves) => {
    if (!initialFen || !uciMoves || uciMoves.length === 0) {
        return [];
    }

    const formattedMoves = [];
    let position = new Chess(initialFen);

    for (const uciMove of uciMoves) {
        const from = uciMove.substring(0, 2);
        const to = uciMove.substring(2, 4);
        const promotion = uciMove.length > 4 ? uciMove.substring(4, 5) : '';

        const move = position.move({ from, to, promotion });
        if (!move) {
            console.error(`Invalid move in engine line: ${uciMove} in position ${position.fen()}`);
            break;
        }

        formattedMoves.push(move.san);
    }

    return formattedMoves;
};

// Prüft die 4 Tricky-Regeln + Ausschlüsse (sehr selten, nie der beste Zug)
const isRareTrickyMove = (fen, halfmoveCount, evaluation, uciMoves, isMainLine) => {
    if (isMainLine || halfmoveCount < 6 || !evaluation || !uciMoves || uciMoves.length < 5 || !fen) {
        return false;
    }

    const rawText = String(evaluation.formattedEvaluation || '');
    if (rawText.includes('M') || rawText.includes('#') || rawText.toLowerCase().includes('mate')) {
        return false;
    }

    const rawScore =
        typeof evaluation.score === 'number'
            ? evaluation.score
            : parseFloat(rawText);

    if (Number.isNaN(rawScore)) return false;

    // 1. "It only costs a little"
    const absScore = Math.abs(rawScore);
    if (absScore < 0.25 || absScore > 1.25) return false;

    try {
        const board = new Chess(fen);
        const firstUci = uciMoves[0];
        const from = firstUci.substring(0, 2);
        const to = firstUci.substring(2, 4);
        const promotion = firstUci.length > 4 ? firstUci.substring(4, 5) : '';

        const move = board.move({ from, to, promotion });
        if (!move) return false;

        // Ausschluss 1: Simply taking a piece back (kurze Tauschvariante)
        if (move.captured && uciMoves.length < 6) return false;

        // Ausschluss 2: Moving a piece back to safety (ruhiger Rückzug ohne Schach/Schlag)
        if (!move.captured && !move.san.includes('+') && !move.san.includes('#')) return false;

        return true;
    } catch {
        return false;
    }
};

export const classifyMoveBadge = (fen, halfmoveCount, evaluation, uciMoves, isMainLine) => {
    if (!evaluation || !uciMoves || uciMoves.length === 0) {
        return null;
    }

    const firstUci = uciMoves[0];
    const rawText = String(evaluation.formattedEvaluation || '');
    const isMate = rawText.includes('M') || rawText.includes('#') || rawText.toLowerCase().includes('mate');

    const rawScore =
        typeof evaluation.score === 'number'
            ? evaluation.score
            : parseFloat(rawText);

    const hasScore = !Number.isNaN(rawScore);
    const absScore = hasScore ? Math.abs(rawScore) : 0;

    // 1. Book (📖) – ZUERST prüfen, damit normale Eröffnungszüge (e4, d4, Nf3...) immer Book sind
    if (halfmoveCount <= 8 && (BOOK_OPENING_MOVES.has(firstUci) || absScore <= 0.85)) {
        return {
            key: 'book',
            symbol: '📖',
            label: 'Book',
            className: 'bg-amber-700 text-amber-100 border-amber-400',
        };
    }

    // 2. Brilliant (!!)
    if (isMate || (isMainLine && hasScore && absScore >= 3.5 && uciMoves.length >= 4)) {
        return {
            key: 'brilliant',
            symbol: '!!',
            label: 'Brilliant',
            className: 'bg-cyan-500 text-slate-950 border-cyan-300',
        };
    }

    // 3. Tricky (!?) – sehr selten, nie Hauptlinie
    if (isRareTrickyMove(fen, halfmoveCount, evaluation, uciMoves, isMainLine)) {
        return {
            key: 'tricky',
            symbol: '!?',
            label: 'Tricky',
            className: 'bg-purple-600 text-white border-purple-300',
        };
    }

    // 4. Best (★)
    if (isMainLine && hasScore && absScore >= 1.5) {
        return {
            key: 'best',
            symbol: '★',
            label: 'Best',
            className: 'bg-emerald-500 text-slate-950 border-emerald-300',
        };
    }

    // 5. Great (!)
    if (isMainLine && hasScore && absScore >= 0.7) {
        return {
            key: 'great',
            symbol: '!',
            label: 'Great',
            className: 'bg-sky-500 text-slate-950 border-sky-300',
        };
    }

    // 6. Blunder (??)
    if (!isMainLine && hasScore && absScore >= 2.5) {
        return {
            key: 'blunder',
            symbol: '??',
            label: 'Blunder',
            className: 'bg-rose-600 text-white border-rose-300',
        };
    }

    // 7. Mistake (?)
    if (!isMainLine && hasScore && absScore >= 1.4) {
        return {
            key: 'mistake',
            symbol: '?',
            label: 'Mistake',
            className: 'bg-orange-500 text-slate-950 border-orange-200',
        };
    }

    // 8. Inaccuracy (?!)
    if (!isMainLine && hasScore && absScore >= 0.6) {
        return {
            key: 'inaccuracy',
            symbol: '?!',
            label: 'Inaccuracy',
            className: 'bg-yellow-400 text-slate-950 border-yellow-200',
        };
    }

    // 9. Excellent (✓)
    if (hasScore && absScore >= 0.25) {
        return {
            key: 'excellent',
            symbol: '✓',
            label: 'Excellent',
            className: 'bg-teal-500 text-slate-950 border-teal-200',
        };
    }

    // 10. Good (·)
    return {
        key: 'good',
        symbol: '·',
        label: 'Good',
        className: 'bg-slate-600 text-slate-100 border-slate-400',
    };
};

export function EngineLine({ uciMoves, evaluation, isMainLine, isLastLine, onMoveClick }) {
    const { turn, halfmoveCount, fen } = useGameDerivedState();

    const baseHalfmoveCount = halfmoveCount;
    const baseIsBlackMove = turn === 'b';

    const evalBgColor =
        evaluation.advantage === 'equal'
            ? 'bg-slate-500 text-slate-100'
            : evaluation.advantage === 'white'
              ? 'bg-slate-100 text-slate-900'
              : 'bg-slate-900 text-slate-100';

    const sanMoves = useMemo(() => uciMovesToSan(fen, uciMoves), [fen, uciMoves]);
    const badge = useMemo(
        () => classifyMoveBadge(fen, halfmoveCount, evaluation, uciMoves, isMainLine),
        [fen, halfmoveCount, evaluation, uciMoves, isMainLine]
    );

    return (
        <div className="flex items-center hover:bg-slate-700 transition-colors text-base gap-2">
            <div
                className={`flex whitespace-nowrap font-mono pl-0.5 pr-1 border-r-2 border-slate-500 rounded-r-3xl ${isMainLine ? 'font-bold' : ''} ${isLastLine ? 'rounded-bl-lg' : ''} ${evalBgColor}`}
            >
                {evaluation.formattedEvaluation}
            </div>

            {badge && (
                <span
                    title={badge.label}
                    className={`inline-flex items-center justify-center min-w-6 h-6 px-1.5 text-xs font-extrabold rounded-full border shrink-0 shadow-sm ${badge.className}`}
                >
                    {badge.symbol}
                </span>
            )}

            <div className="flex gap-1 text-slate-300 whitespace-nowrap overflow-x-auto scrollbar-none">
                {sanMoves.map((san, idx) => {
                    const number = Math.floor((baseHalfmoveCount + idx) / 2) + 1;
                    const isBlackMove = baseIsBlackMove ? idx % 2 === 0 : idx % 2 === 1;
                    const showMoveNumber = !isBlackMove || idx === 0;

                    return (
                        <button
                            key={idx}
                            onClick={() => onMoveClick(sanMoves.slice(0, idx + 1))}
                            className="hover:text-slate-100 hover:underline transition-colors flex-none"
                        >
                            {showMoveNumber && (
                                <span className="text-slate-500 mr-1">
                                    {number}
                                    {isBlackMove ? '...' : '.'}
                                </span>
                            )}
                            {san}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
