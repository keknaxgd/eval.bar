import React, { useMemo } from 'react';
import { useGameDerivedState } from '../../hooks/stores/useGameStore';
import { Chess } from 'cm-chess';

export const BADGES = {
    book: {
        key: 'book',
        symbol: '📖',
        label: 'Book',
        className: 'bg-amber-700 text-amber-100 border-amber-400',
    },
    brilliant: {
        key: 'brilliant',
        symbol: '!!',
        label: 'Brilliant',
        className: 'bg-cyan-400 text-slate-950 border-cyan-200',
    },
    best: {
        key: 'best',
        symbol: '★',
        label: 'Best',
        className: 'bg-emerald-500 text-slate-950 border-emerald-200',
    },
    great: {
        key: 'great',
        symbol: '!',
        label: 'Great',
        className: 'bg-sky-400 text-slate-950 border-sky-200',
    },
    tricky: {
        key: 'tricky',
        symbol: '!?',
        label: 'Tricky',
        className: 'bg-purple-600 text-white border-purple-200',
    },
    excellent: {
        key: 'excellent',
        symbol: '✓',
        label: 'Excellent',
        className: 'bg-teal-400 text-slate-950 border-teal-200',
    },
    good: {
        key: 'good',
        symbol: '·',
        label: 'Good',
        className: 'bg-slate-600 text-slate-100 border-slate-400',
    },
    inaccuracy: {
        key: 'inaccuracy',
        symbol: '?!',
        label: 'Inaccuracy',
        className: 'bg-amber-300 text-slate-950 border-amber-100',
    },
    mistake: {
        key: 'mistake',
        symbol: '?',
        label: 'Mistake',
        className: 'bg-orange-500 text-slate-950 border-orange-200',
    },
    blunder: {
        key: 'blunder',
        symbol: '??',
        label: 'Blunder',
        className: 'bg-rose-600 text-white border-rose-300',
    },
};

const BOOK_OPENING_MOVES = new Set([
    'e2e4', 'd2d4', 'c2c4', 'g1f3', 'b1c3', 'g2g3', 'b2b3', 'f2f4',
    'e7e5', 'c7c5', 'e7e6', 'c7c6', 'd7d5', 'g8f6', 'd7d6', 'g7g6', 'b8c6',
]);

const parseNumericScore = (evaluation) => {
    if (!evaluation) return null;
    if (typeof evaluation.score === 'number' && !Number.isNaN(evaluation.score)) {
        return evaluation.score;
    }
    const parsed = parseFloat(String(evaluation.formattedEvaluation || '').replace('+', ''));
    return Number.isNaN(parsed) ? null : parsed;
};

// Prüft die 4 Tricky-Regeln + 2 Ausschlüsse
export const isTrickyByChecklist = (fen, halfmoveCount, evaluation, uciMoves, isMainLine) => {
    // Grundregel: Nie der beste Zug & nicht in der Eröffnung
    if (isMainLine || halfmoveCount < 6 || !fen || !uciMoves || uciMoves.length < 5) {
        return false;
    }

    const rawText = String(evaluation?.formattedEvaluation || '');
    if (rawText.includes('M') || rawText.includes('#') || rawText.toLowerCase().includes('mate')) {
        return false;
    }

    const score = parseNumericScore(evaluation);
    if (score === null) return false;

    // 1. "It only costs a little"
    const absScore = Math.abs(score);
    if (absScore < 0.2 || absScore > 1.0) {
        return false;
    }

    try {
        const board = new Chess(fen);
        const uci = uciMoves[0];
        const move = board.move({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            promotion: uci.length > 4 ? uci.slice(4, 5) : '',
        });
        if (!move) return false;

        // X "Simply taking a piece back" (einfaches Zurückschlagen ausschließen)
        if (move.captured && uciMoves.length < 6) {
            return false;
        }

        // X "Moving a piece back to safety" (ruhigen Rückzug ohne Angriff/Schach ausschließen)
        if (!move.captured && !move.san.includes('+') && !move.san.includes('#')) {
            return false;
        }

        // 2. "It's a sacrifice, or a threat (a fork, a mate threat)"
        const isTacticalThreat = Boolean(move.captured) || move.san.includes('+') || uciMoves.length >= 6;
        if (!isTacticalThreat) {
            return false;
        }

        // 3 & 4. Ungewöhnliche Alternative abseits der Hauptlinie
        return true;
    } catch {
        return false;
    }
};

export const classifyMoveBadge = (fen, halfmoveCount, evaluation, uciMoves, isMainLine) => {
    // In der Grundstellung ohne gespielten Zug keine Badges anzeigen
    if (halfmoveCount === 0 || !evaluation || !uciMoves || uciMoves.length === 0) {
        return null;
    }

    const firstUci = uciMoves[0];
    const rawText = String(evaluation.formattedEvaluation || '');
    const isMate = rawText.includes('M') || rawText.includes('#') || rawText.toLowerCase().includes('mate');
    const score = parseNumericScore(evaluation);

    // 1. Book (Eröffnung) – unabhängig von der Engine-Punktzahl
    if (halfmoveCount <= 8 && !isMate && BOOK_OPENING_MOVES.has(firstUci)) {
        return BADGES.book;
    }

    // 2. Hauptlinie = IMMER Best (oder Brilliant bei Matt)
    if (isMainLine) {
        if (isMate) return BADGES.brilliant;
        return BADGES.best;
    }

    // 3. Tricky (!?) nach deiner Checkliste (selten, nur Nebenlinien)
    if (isTrickyByChecklist(fen, halfmoveCount, evaluation, uciMoves, isMainLine)) {
        return BADGES.tricky;
    }

    // 4. Nebenlinien: Fehler nur bei negativem Score (nie bei +3 Vorteil!)
    if (score !== null) {
        if (score <= -2.5) return BADGES.blunder;
        if (score <= -1.3) return BADGES.mistake;
        if (score <= -0.6) return BADGES.inaccuracy;
        if (score >= 0.8) return BADGES.great;
        if (score >= 0.25) return BADGES.excellent;
    }

    return BADGES.good;
};

const uciMovesToSan = (initialFen, uciMoves) => {
    if (!initialFen || !uciMoves || uciMoves.length === 0) return [];
    const formattedMoves = [];
    const position = new Chess(initialFen);

    for (const uciMove of uciMoves) {
        const move = position.move({
            from: uciMove.slice(0, 2),
            to: uciMove.slice(2, 4),
            promotion: uciMove.length > 4 ? uciMove.slice(4, 5) : '',
        });
        if (!move) break;
        formattedMoves.push(move.san);
    }

    return formattedMoves;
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
                    className={`inline-flex items-center justify-center min-w-6 h-5 px-1.5 text-xs font-extrabold rounded-full border shrink-0 shadow-sm ${badge.className}`}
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
