"use client";

import type { Choice, RoomPublic } from "@/lib/types";

const LABELS: Record<Choice, string> = { A: "A", B: "B", C: "C", D: "D" };

export function QuizStage({
  room,
  now,
  teacher,
  onAnswer,
  onLock,
  onCorrect,
  onNext,
  onFinish,
  onDismiss,
  onStart,
  count,
  timer,
  onCount,
  onTimer,
}: {
  room: RoomPublic;
  now: number;
  teacher: boolean;
  onAnswer: (choice: Choice) => void;
  onLock: () => void;
  onCorrect: (choice: Choice) => void;
  onNext: () => void;
  onFinish: () => void;
  onDismiss: () => void;
  onStart: () => void;
  count: number;
  timer: 0 | 30 | 60;
  onCount: (n: number) => void;
  onTimer: (n: 0 | 30 | 60) => void;
}) {
  const question = room.quiz.questions[room.quiz.currentIndex];
  const remain =
    question && question.timer > 0 ? Math.max(0, question.timer - Math.floor((now - question.startedAt) / 1000)) : null;
  const mine = question && room.you ? question.answers[room.you.id] : undefined;
  const showBoard = room.quiz.showingBoard || room.quiz.finished;

  if (!room.quiz.active && !room.quiz.finished && teacher) {
    return (
      <div className="quiz">
        <div className="quiz-top">
          <span>Canlı test</span>
          <button type="button" className="icon-btn" onClick={onDismiss}>
            Kapat
          </button>
        </div>
        <p>Soru sayısı</p>
        <input className="inp" type="number" min={1} max={40} value={count} onChange={(e) => onCount(Number(e.target.value))} />
        <p>Süre</p>
        <select className="inp" value={timer} onChange={(e) => onTimer(Number(e.target.value) as 0 | 30 | 60)}>
          <option value={30}>30 sn</option>
          <option value={60}>60 sn</option>
          <option value={0}>Süresiz</option>
        </select>
        <p>Doğru şık önceden girilmez. Soruyu çözdükten sonra doğru seçeneği işaretlersiniz.</p>
        <button type="button" className="join-btn" onClick={onStart}>
          Testi başlat
        </button>
      </div>
    );
  }

  if (!room.quiz.active && !showBoard) return null;

  return (
    <div className="quiz">
      <div className="quiz-top">
        <span>
          {room.quiz.finished ? "Sonuçlar" : `Soru ${(question?.index ?? 0) + 1} / ${room.quiz.plannedCount}`}
        </span>
        {remain !== null && !showBoard && <div className="quiz-count">{remain}</div>}
        {teacher && (
          <button type="button" className="icon-btn" onClick={room.quiz.finished ? onDismiss : onFinish}>
            {room.quiz.finished ? "Kapat" : "Bitir"}
          </button>
        )}
      </div>

      {!showBoard && question && (
        <>
          <div className="quiz-grid">
            {(["A", "B", "C", "D"] as Choice[]).map((choice) => (
              <button
                key={choice}
                type="button"
                className={`quiz-tile ${choice}`}
                disabled={teacher || Boolean(mine) || question.locked || (remain !== null && remain <= 0)}
                onClick={() => onAnswer(choice)}
              >
                {LABELS[choice]}
              </button>
            ))}
          </div>
          {mine && <p style={{ textAlign: "center", fontWeight: 800 }}>Yanıtınız alındı: {mine.choice}</p>}
          {teacher && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
              <span>
                {room.markedCount} öğrenci işaretledi
              </span>
              <button type="button" className="icon-btn" onClick={onLock}>
                Yanıtları kilitle
              </button>
              {(["A", "B", "C", "D"] as Choice[]).map((choice) => (
                <button key={choice} type="button" className="icon-btn" onClick={() => onCorrect(choice)}>
                  Doğru {choice}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {showBoard && (
        <div className="board-list">
          {question?.correct && <p style={{ fontWeight: 900 }}>Doğru şık: {question.correct}</p>}
          {room.scores.map((row, index) => (
            <div key={row.id} className="board-row" style={{ animationDelay: `${index * 60}ms` }}>
              <span>
                {index + 1}. {row.name}
              </span>
              <span>
                {row.score} puan · {row.correct} doğru
              </span>
            </div>
          ))}
          {teacher && !room.quiz.finished && (
            <button type="button" className="join-btn" onClick={onNext}>
              {room.quiz.questions.length >= room.quiz.plannedCount ? "Sonuçları göster" : "Sonraki soru"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
