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

// Prüft die Tricky (!?) Bedingungen möglichst nah an der 4-Punkte-Checkliste + Ausschlüssen
const isTrickyExclamationQuestion = (fen, evaluation, uciMoves, isMainLine) => {
    // 1. Nie der beste Zug auf dem Brett
    if (isMainLine || !evaluation || !uciMoves || uciMoves.length < 5) {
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

    // 2. "It only costs a little" -> nur ein kleiner Nachteil / kein grober Fehler
    const absScore = Math.abs(rawScore);
    if (absScore < 0.25 || absScore > 1.15) {
        return false;
    }

    // 3. Ausschlüsse prüfen: kein einfaches Zurückschlagen oder reines Zurückziehen
    if (!fen) return false;

    try {
        const board = new Chess(fen);
        const firstUci = uciMoves[0];
        const from = firstUci.substring(0, 2);
        const to = firstUci.substring(2, 4);
        const promotion = firstUci.length > 4 ? firstUci.substring(4, 5) : '';

        const move = board.move({ from, to, promotion });
        if (!move) return false;

        // "Simply taking a piece back" ausschließen, wenn es nur ein reiner Tausch ohne Folge-Taktik ist
        const isSimpleRecapture = Boolean(move.captured) && uciMoves.length < 6;
        if (isSimpleRecapture) {
            return false;
        }

        // "Moving a piece back to safety" grob ausschließen (kein Schlagzug & kein Schach)
        const isQuietRetreat = !move.captured && !move.san.includes('+') && !move.san.includes('#');
        if (isQuietRetreat) {
            return false;
        }

        // 4. Seltenheit / unüblicher Zug: Rand-/Flanken- oder Bauern-/Figurenzug mit Tiefe
        const isRareOrUnusual =
            ['a', 'h', '1', '8'].includes(to[0]) ||
            ['a', 'h', '1', '8'].includes(to[1]) ||
            Boolean(move.captured) ||
            move.san.includes('+');

        return isRareOrUnusual;
    } catch {
        return false;
    }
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
    const isTricky = useMemo(
        () => isTrickyExclamationQuestion(fen, evaluation, uciMoves, isMainLine),
        [fen, evaluation, uciMoves, isMainLine]
    );

    return (
        <div className="flex items-center hover:bg-slate-700 transition-colors text-base gap-2">
            <div
                className={`flex whitespace-nowrap font-mono pl-0.5 pr-1 border-r-2 border-slate-500 rounded-r-3xl ${isMainLine ? 'font-bold' : ''} ${isLastLine ? 'rounded-bl-lg' : ''} ${evalBgColor}`}
            >
                {evaluation.formattedEvaluation}
            </div>

            {isTricky && (
                <span
                    title="Tricky (!?): Kostet nur wenig, ist nicht der beste Zug und erzeugt eine knifflige Drohung"
                    className="inline-flex items-center justify-center px-1.5 h-6 text-xs font-extrabold rounded-full bg-purple-600 text-white border border-purple-300 shrink-0 shadow-sm"
                >
                    !?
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
