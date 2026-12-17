import React, { useMemo } from 'react';
import { useGameDerivedState } from '../../hooks/stores/useGameStore';
import { Chess } from 'cm-chess';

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

// Vergibt ein Chess.com-ähnliches Icon basierend auf der Engine-Bewertung
const getMoveBadge = (evaluation, uciMoves, isMainLine) => {
    if (!evaluation || !uciMoves || uciMoves.length === 0) {
        return null;
    }

    const rawText = String(evaluation.formattedEvaluation || '');
    const isMate = rawText.includes('M') || rawText.includes('#');

    if (isMate && isMainLine) {
        return {
            symbol: '!!',
            label: 'Brillant / Matt',
            className: 'bg-cyan-500 text-slate-950 border-cyan-300',
        };
    }

    const rawScore =
        typeof evaluation.score === 'number'
            ? evaluation.score
            : parseFloat(rawText);

    if (Number.isNaN(rawScore)) {
        return null;
    }

    const absScore = Math.abs(rawScore);

// Deutlich strengere und seltenere Tricky-Regel für EngineLine.jsx
const isRareTrickyAlternative = (evaluation, uciMoves, isMainLine) => {
    if (!evaluation || !uciMoves || uciMoves.length < 6 || isMainLine) {
        return false;
    }

    const rawText = String(evaluation.formattedEvaluation || '');
    if (rawText.includes('M') || rawText.includes('#') || rawText.includes('Mate')) {
        return false;
    }

    const rawScore =
        typeof evaluation.score === 'number'
            ? evaluation.score
            : parseFloat(rawText);

    if (Number.isNaN(rawScore)) {
        return false;
    }

    const absScore = Math.abs(rawScore);

    // Sehr enges Fenster nur für seltene, versteckte Alternativzüge (nicht Hauptlinie)
    return absScore >= 1.45 && absScore <= 1.75;
};

    // 2. Klarer Vorteil / Best
    if (isMainLine && absScore > 2.0) {
        return {
            symbol: '★',
            label: 'Best',
            className: 'bg-emerald-500 text-slate-950 border-emerald-300',
        };
    }

    // 3. Ungenau / Knappe Stellung
    if (!isMainLine && absScore >= 0.8 && absScore <= 1.8) {
        return {
            symbol: '?',
            label: 'Mistake / Ungenau',
            className: 'bg-amber-400 text-slate-950 border-amber-200',
        };
    }

    // 4. Sehr schlechte Alternative
    if (!isMainLine && absScore > 2.5) {
        return {
            symbol: '??',
            label: 'Blunder',
            className: 'bg-rose-600 text-white border-rose-300',
        };
    }

    return null;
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
        () => getMoveBadge(evaluation, uciMoves, isMainLine),
        [evaluation, uciMoves, isMainLine]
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
                    className={`inline-flex items-center justify-center w-6 h-6 text-xs font-extrabold rounded-full border shrink-0 shadow-sm ${badge.className}`}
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
