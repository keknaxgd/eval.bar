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

const isRareTrickyMove = (fen, evaluation, uciMoves, isMainLine) => {
    if (isMainLine || !evaluation || !uciMoves || uciMoves.length < 4 || !fen) {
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

    if (Number.isNaN(rawScore)) {
        return false;
    }

    const absScore = Math.abs(rawScore);
    if (absScore < 0.25 || absScore > 1.45) {
        return false;
    }

    try {
        const board = new Chess(fen);
        const firstUci = uciMoves[0];
        const from = firstUci.substring(0, 2);
        const to = firstUci.substring(2, 4);
        const promotion = firstUci.length > 4 ? firstUci.substring(4, 5) : '';

        const move = board.move({ from, to, promotion });
        if (!move) return false;

        // Kein bloßes Zurückziehen ohne Schlagzug/Schach
        const isQuietRetreat = !move.captured && !move.san.includes('+') && !move.san.includes('#');
        if (isQuietRetreat && absScore < 0.6) {
            return false;
        }

        // Kein reines Zurückschlagen in kurzen Varianten
        if (move.captured && uciMoves.length < 5) {
            return false;
        }

        return Boolean(move.captured) || move.san.includes('+') || uciMoves.length >= 6;
    } catch {
        return false;
    }
};

const getMoveClassification = (fen, halfmoveCount, evaluation, uciMoves, isMainLine) => {
    if (!evaluation || !uciMoves || uciMoves.length === 0) {
        return null;
    }

    const rawText = String(evaluation.formattedEvaluation || '');
    const isMate = rawText.includes('M') || rawText.includes('#') || rawText.toLowerCase().includes('mate');

    const rawScore =
        typeof evaluation.score === 'number'
            ? evaluation.score
            : parseFloat(rawText);

    const hasScore = !Number.isNaN(rawScore);
    const absScore = hasScore ? Math.abs(rawScore) : 0;

    // 1. Brilliant (!!)
    if (isMate || (isMainLine && hasScore && absScore >= 3.5 && uciMoves.length >= 4)) {
        return {
            key: 'brilliant',
            symbol: '!!',
            label: 'Brilliant',
            className: 'bg-cyan-500 text-slate-950 border-cyan-300',
        };
    }

    // 2. Tricky (!?) - selten, nie Hauptlinie
    if (isRareTrickyMove(fen, evaluation, uciMoves, isMainLine)) {
        return {
            key: 'tricky',
            symbol: '!?',
            label: 'Tricky',
            className: 'bg-purple-600 text-white border-purple-300',
        };
    }

    // 3. Best (★)
    if (isMainLine && hasScore && absScore >= 1.5) {
        return {
            key: 'best',
            symbol: '★',
            label: 'Best',
            className: 'bg-emerald-500 text-slate-950 border-emerald-300',
        };
    }

    // 4. Great (!)
    if (isMainLine && hasScore && absScore >= 0.7) {
        return {
            key: 'great',
            symbol: '!',
            label: 'Great',
            className: 'bg-sky-500 text-slate-950 border-sky-300',
        };
    }

    // 5. Book (📖) - frühe Eröffnung mit ausgeglichener Stellung
    if (halfmoveCount <= 10 && (!hasScore || absScore <= 0.6)) {
        return {
            key: 'book',
            symbol: '📖',
            label: 'Book',
            className: 'bg-amber-700 text-amber-100 border-amber-400',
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
        () => getMoveClassification(fen, halfmoveCount, evaluation, uciMoves, isMainLine),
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
