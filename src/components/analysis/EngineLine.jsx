import React, { useMemo } from 'react';
import { useGameDerivedState } from '../../hooks/stores/useGameStore';
import { Chess } from 'cm-chess';

const BADGES = {
    book: {
        symbol: 'Book',
        label: 'Book',
        className: 'bg-amber-700 text-amber-100 border-amber-400',
    },
    best: {
        symbol: '★',
        label: 'Best',
        className: 'bg-emerald-500 text-slate-950 border-emerald-200',
    },
    great: {
        symbol: '!',
        label: 'Great',
        className: 'bg-sky-400 text-slate-950 border-sky-200',
    },
    brilliant: {
        symbol: '!!',
        label: 'Brilliant',
        className: 'bg-cyan-400 text-slate-950 border-cyan-200',
    },
    tricky: {
        symbol: '!?',
        label: 'Tricky',
        className: 'bg-purple-600 text-white border-purple-200',
    },
    good: {
        symbol: '·',
        label: 'Good',
        className: 'bg-slate-600 text-slate-100 border-slate-400',
    },
    inaccuracy: {
        symbol: '?!',
        label: 'Inaccuracy',
        className: 'bg-amber-300 text-slate-950 border-amber-100',
    },
    mistake: {
        symbol: '?',
        label: 'Mistake',
        className: 'bg-orange-500 text-slate-950 border-orange-200',
    },
    blunder: {
        symbol: '??',
        label: 'Blunder',
        className: 'bg-rose-600 text-white border-rose-300',
    },
};

const parseScore = (evaluation) => {
    if (!evaluation) return null;
    if (typeof evaluation.score === 'number' && !Number.isNaN(evaluation.score)) {
        return evaluation.score;
    }
    const n = parseFloat(String(evaluation.formattedEvaluation || '').replace('+', ''));
    return Number.isNaN(n) ? null : n;
};

// Prüft die 4 Tricky-Punkte + 2 Ausschlüsse aus der Checkliste (nie Hauptlinie, sehr selten)
const isTrickyByChecklist = (fen, halfmoveCount, evaluation, uciMoves, isMainLine) => {
    if (isMainLine || halfmoveCount < 6 || !fen || !uciMoves || uciMoves.length < 5) {
        return false;
    }

    const raw = String(evaluation?.formattedEvaluation || '');
    if (raw.includes('M') || raw.includes('#') || raw.toLowerCase().includes('mate')) {
        return false;
    }

    const score = parseScore(evaluation);
    if (score === null) return false;

    // 1. "It only costs a little" (keine großen Verluste)
    const absScore = Math.abs(score);
    if (absScore < 0.2 || absScore > 1.0) return false;

    try {
        const board = new Chess(fen);
        const uci = uciMoves[0];
        const move = board.move({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            promotion: uci.length > 4 ? uci.slice(4, 5) : '',
        });
        if (!move) return false;

        // X "Simply taking a piece back"
        if (move.captured && uciMoves.length < 6) return false;

        // X "Moving a piece back to safety"
        if (!move.captured && !move.san.includes('+') && !move.san.includes('#')) return false;

        // 2. Opfer oder Drohung (Schlagzug / Schach / tiefe taktische Linie)
        const hasThreatOrSacrifice = Boolean(move.captured) || move.san.includes('+') || uciMoves.length >= 6;
        if (!hasThreatOrSacrifice) return false;

        // 3 & 4. Ungewöhnlicher Zug, nicht der beste Zug der Engine
        return true;
    } catch {
        return false;
    }
};

const getLineBadge = (fen, halfmoveCount, evaluation, uciMoves, isMainLine) => {
    // In der Startstellung (0 gespielte Halbzüge) keine Ratings anzeigen
    if (halfmoveCount === 0 || !evaluation || !uciMoves || uciMoves.length === 0) {
        return null;
    }

    const raw = String(evaluation.formattedEvaluation || '');
    const isMate = raw.includes('M') || raw.includes('#') || raw.toLowerCase().includes('mate');
    const score = parseScore(evaluation);
    const absScore = score !== null ? Math.abs(score) : null;

    // Frühe Eröffnung (bis Halbzug 8) -> Book
    if (halfmoveCount <= 8 && !isMate && (absScore === null || absScore <= 0.8)) {
        return BADGES.book;
    }

    // Tricky (!?) nach Checkliste
    if (isTrickyByChecklist(fen, halfmoveCount, evaluation, uciMoves, isMainLine)) {
        return BADGES.tricky;
    }

    // Hauptlinie (bester Engine-Zug)
    if (isMainLine) {
        if (isMate) return BADGES.brilliant;
        if (absScore !== null && absScore >= 2.0) return BADGES.best;
        if (absScore !== null && absScore >= 0.8) return BADGES.great;
        return BADGES.good;
    }

    // Nebenlinien: nur bei klarem Nachteil Inaccuracy / Mistake / Blunder (nie bei +3 Vorteil!)
    if (score !== null && score <= -2.5) return BADGES.blunder;
    if (score !== null && score <= -1.3) return BADGES.mistake;
    if (score !== null && score <= -0.6) return BADGES.inaccuracy;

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
        () => getLineBadge(fen, halfmoveCount, evaluation, uciMoves, isMainLine),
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
