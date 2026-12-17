import React, { useMemo } from 'react';
import { useGameDerivedState } from '../../hooks/stores/useGameStore';
import { Chess } from 'cm-chess';

const BADGE_STYLES = {
    brilliant: {
        symbol: '!!',
        label: 'Brilliant',
        className: 'bg-cyan-400 text-slate-950 border-cyan-200',
    },
    best: {
        symbol: '★',
        label: 'Best',
        className: 'bg-emerald-400 text-slate-950 border-emerald-200',
    },
    great: {
        symbol: '!',
        label: 'Great',
        className: 'bg-sky-400 text-slate-950 border-sky-200',
    },
    tricky: {
        symbol: '!?',
        label: 'Tricky',
        className: 'bg-purple-500 text-white border-purple-200',
    },
    excellent: {
        symbol: '✓',
        label: 'Excellent',
        className: 'bg-teal-400 text-slate-950 border-teal-200',
    },
    good: {
        symbol: '·',
        label: 'Good',
        className: 'bg-slate-600 text-slate-100 border-slate-400',
    },
    book: {
        symbol: 'Book',
        label: 'Book',
        className: 'bg-amber-700 text-amber-100 border-amber-400',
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

const parseNumericScore = (evaluation) => {
    if (!evaluation) return null;
    if (typeof evaluation.score === 'number' && !Number.isNaN(evaluation.score)) {
        return evaluation.score;
    }
    const parsed = parseFloat(String(evaluation.formattedEvaluation || '').replace('+', ''));
    return Number.isNaN(parsed) ? null : parsed;
};

const buildRatedMoves = (initialFen, uciMoves, evaluation, baseHalfmoveCount, isMainLine) => {
    if (!initialFen || !uciMoves || uciMoves.length === 0) {
        return [];
    }

    // In der Grundstellung ohne gespielte Züge keine Ratings anzeigen
    if (baseHalfmoveCount === 0 && !uciMoves.length) {
        return [];
    }

    const rawText = String(evaluation?.formattedEvaluation || '');
    const isMate = rawText.includes('M') || rawText.includes('#') || rawText.toLowerCase().includes('mate');
    const score = parseNumericScore(evaluation);
    const absScore = score !== null ? Math.abs(score) : null;

    const position = new Chess(initialFen);
    const rated = [];

    uciMoves.forEach((uciMove, idx) => {
        const from = uciMove.substring(0, 2);
        const to = uciMove.substring(2, 4);
        const promotion = uciMove.length > 4 ? uciMove.substring(4, 5) : '';

        const move = position.move({ from, to, promotion });
        if (!move) {
            return;
        }

        const moveHalfmove = baseHalfmoveCount + idx;
        let badgeKey = null;

        // Badges nur sinnvoll auf die ersten Züge der Variante setzen und nie vor Zugbeginn
        if (idx <= 1) {
            const isOpeningBook =
                moveHalfmove < 8 &&
                !move.captured &&
                !move.san.includes('+') &&
                !move.san.includes('#') &&
                (absScore === null || absScore <= 0.65);

            const isTrickyCandidate =
                !isMainLine &&
                moveHalfmove >= 6 &&
                !isMate &&
                absScore !== null &&
                absScore >= 0.35 &&
                absScore <= 1.2 &&
                uciMoves.length >= 6 &&
                (Boolean(move.captured) || move.san.includes('+')) &&
                !(Boolean(move.captured) && uciMoves.length < 6);

            if (isOpeningBook) {
                badgeKey = 'book';
            } else if (isTrickyCandidate) {
                badgeKey = 'tricky';
            } else if (isMate && isMainLine && idx === 0) {
                badgeKey = 'brilliant';
            } else if (isMainLine && absScore !== null && absScore >= 2.0 && idx === 0) {
                badgeKey = 'best';
            } else if (isMainLine && absScore !== null && absScore >= 0.8 && idx === 0) {
                badgeKey = 'great';
            } else if (!isMainLine && absScore !== null && absScore >= 2.5 && idx === 0) {
                badgeKey = 'blunder';
            } else if (!isMainLine && absScore !== null && absScore >= 1.4 && idx === 0) {
                badgeKey = 'mistake';
            } else if (!isMainLine && absScore !== null && absScore >= 0.6 && idx === 0) {
                badgeKey = 'inaccuracy';
            } else if (idx === 0 && absScore !== null && absScore >= 0.25) {
                badgeKey = 'excellent';
            } else if (idx === 0) {
                badgeKey = 'good';
            }
        }

        rated.push({
            san: move.san,
            from,
            to,
            badge: badgeKey ? BADGE_STYLES[badgeKey] : null,
        });
    });

    return rated;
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

    const ratedMoves = useMemo(
        () => buildRatedMoves(fen, uciMoves, evaluation, baseHalfmoveCount, isMainLine),
        [fen, uciMoves, evaluation, baseHalfmoveCount, isMainLine]
    );

    const sanMoves = useMemo(() => ratedMoves.map((m) => m.san), [ratedMoves]);

    return (
        <div className="flex items-center hover:bg-slate-700 transition-colors text-base gap-2">
            <div
                className={`flex whitespace-nowrap font-mono pl-0.5 pr-1 border-r-2 border-slate-500 rounded-r-3xl ${isMainLine ? 'font-bold' : ''} ${isLastLine ? 'rounded-bl-lg' : ''} ${evalBgColor}`}
            >
                {evaluation.formattedEvaluation}
            </div>

            <div className="flex items-center gap-1.5 text-slate-300 whitespace-nowrap overflow-x-auto scrollbar-none">
                {ratedMoves.map((item, idx) => {
                    const number = Math.floor((baseHalfmoveCount + idx) / 2) + 1;
                    const isBlackMove = baseIsBlackMove ? idx % 2 === 0 : idx % 2 === 1;
                    const showMoveNumber = !isBlackMove || idx === 0;

                    return (
                        <div key={idx} className="inline-flex items-center gap-1 flex-none">
                            <button
                                onClick={() => onMoveClick(sanMoves.slice(0, idx + 1))}
                                className="hover:text-slate-100 hover:underline transition-colors"
                            >
                                {showMoveNumber && (
                                    <span className="text-slate-500 mr-1">
                                        {number}
                                        {isBlackMove ? '...' : '.'}
                                    </span>
                                )}
                                {item.san}
                            </button>

                            {item.badge && (
                                <span
                                    title={item.badge.label}
                                    className={`inline-flex items-center justify-center min-w-5 h-5 px-1 text-[11px] font-extrabold rounded-full border leading-none ${item.badge.className}`}
                                >
                                    {item.badge.symbol}
                                </span>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
