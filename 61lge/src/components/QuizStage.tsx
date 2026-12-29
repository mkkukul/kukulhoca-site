"use client";

import { useState } from "react";
import type { Choice, QuestionKind, RoomPublic } from "@/lib/types";

const LABELS: Record<Choice, string> = { A: "A", B: "B", C: "C", D: "D", E: "E" };

function choicesFor(kind: QuestionKind): Choice[] {
  if (kind === "abcde") return ["A", "B", "C", "D", "E"];
  return ["A", "B", "C", "D"];
}

export function QuizStage({
  room,
  now,
  teacher,
  onAnswer,
  onText,
  onLock,
  onCorrect,
  onMark,
  onReveal,
  onNext,
  onFinish,
  onDismiss,
  onStart,
  count,
  timer,
  kind,
  onCount,
  onTimer,
  onKind,
}: {
  room: RoomPublic;
  now: number;
  teacher: boolean;
  onAnswer: (choice: Choice) => void;
  onText: (text: string) => void;
  onLock: () => void;
  onCorrect: (choice: Choice) => void;
  onMark: (participantId: string, accepted: boolean) => void;
  onReveal: () => void;
  onNext: () => void;
  onFinish: () => void;
  onDismiss: () => void;
  onStart: () => void;
  count: number;
  timer: 0 | 30 | 60;
  kind: QuestionKind;
  onCount: (n: number) => void;
  onTimer: (n: 0 | 30 | 60) => void;
  onKind: (kind: QuestionKind) => void;
}) {
  const question = room.quiz.questions[room.quiz.currentIndex];
  const remain =
    question && question.timer > 0 ? Math.max(0, question.timer - Math.floor((now - question.startedAt) / 1000)) : null;
  const mine = question && room.you ? question.answers[room.you.id] : undefined;
  const showBoard = room.quiz.showingBoard || room.quiz.finished;
  const [draft, setDraft] = useState("");
  const choices = choicesFor(question?.kind || kind);

  if (!room.quiz.active && !room.quiz.finished && teacher) {
    return (
      <div className="quiz">
        <div className="quiz-setup">
          <div className="quiz-top">
            <span>Canlı test</span>
            <button type="button" className="quiz-close" onClick={onDismiss}>
              Kapat
            </button>
          </div>
          <h2>Testi kur</h2>
          <label>
            Soru sayısı
            <input
              className="quiz-inp"
              type="number"
              min={1}
              max={40}
              value={count}
              onChange={(e) => onCount(Number(e.target.value))}
            />
          </label>
          <label>
            Süre
            <select className="quiz-inp" value={timer} onChange={(e) => onTimer(Number(e.target.value) as 0 | 30 | 60)}>
              <option value={30}>30 sn</option>
              <option value={60}>60 sn</option>
              <option value={0}>Süresiz</option>
            </select>
          </label>
          <label>
            İlk soru türü
            <select className="quiz-inp" value={kind} onChange={(e) => onKind(e.target.value as QuestionKind)}>
              <option value="abcd">ABCD</option>
              <option value="abcde">ABCDE</option>
              <option value="blank">Boşluk doldurma</option>
            </select>
          </label>
          <p>Doğru yanıt önceden girilmez. Soruyu çözdükten sonra doğru şıkkı veya doğru yazılı yanıtları işaretlersiniz.</p>
          <button type="button" className="quiz-start" onClick={onStart}>
            Testi başlat
          </button>
        </div>
      </div>
    );
  }

  if (!room.quiz.active && !showBoard) return null;

  return (
    <div className="quiz">
      <div className="quiz-top">
        <span>{room.quiz.finished ? "Sonuçlar" : `Soru ${(question?.index ?? 0) + 1} / ${room.quiz.plannedCount}`}</span>
        {remain !== null && !showBoard && <div className="quiz-count">{remain}</div>}
        {teacher && (
          <button type="button" className="quiz-close" onClick={room.quiz.finished ? onDismiss : onFinish}>
            {room.quiz.finished ? "Kapat" : "Bitir"}
          </button>
        )}
      </div>

      {!showBoard && question && question.kind !== "blank" && (
        <>
          <div className={`quiz-grid ${choices.length === 5 ? "five" : ""}`}>
            {choices.map((choice) => (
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
          {mine?.choice && <p className="quiz-note">Yanıtınız alındı: {mine.choice}</p>}
          {teacher && (
            <div className="quiz-actions">
              <span>{room.markedCount} öğrenci işaretledi</span>
              <button type="button" className="quiz-close" onClick={onLock}>
                Yanıtları kilitle
              </button>
              {choices.map((choice) => (
                <button key={choice} type="button" className="quiz-close" onClick={() => onCorrect(choice)}>
                  Doğru {choice}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {!showBoard && question && question.kind === "blank" && (
        <div className="quiz-blank">
          {!teacher && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!mine) onText(draft);
              }}
            >
              <input
                className="quiz-inp"
                value={mine?.text || draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={80}
                placeholder="Kısa yanıtınız"
                disabled={Boolean(mine) || question.locked || (remain !== null && remain <= 0)}
              />
              <button type="submit" className="quiz-start" disabled={Boolean(mine) || question.locked}>
                Gönder
              </button>
            </form>
          )}
          {mine?.text && <p className="quiz-note">Yanıtınız alındı.</p>}
          {teacher && (
            <div className="board-list">
              <p className="quiz-note">{room.markedCount} yanıt geldi. Doğru olanları işaretleyin.</p>
              {Object.entries(question.answers).map(([id, answer]) => {
                const person = room.participants.find((item) => item.id === id);
                return (
                  <label key={id} className="board-row">
                    <span>
                      {person?.name || "Öğrenci"}: {answer.text}
                    </span>
                    <input type="checkbox" checked={Boolean(answer.accepted)} onChange={(e) => onMark(id, e.target.checked)} />
                  </label>
                );
              })}
              <button type="button" className="quiz-close" onClick={onLock}>
                Yanıtları kilitle
              </button>
              <button type="button" className="quiz-start" onClick={onReveal}>
                Sonuçları göster
              </button>
            </div>
          )}
        </div>
      )}

      {showBoard && (
        <div className="board-list">
          {question?.correct && <p className="quiz-note">Doğru şık: {question.correct}</p>}
          {question?.kind === "blank" && <p className="quiz-note">Doğru yazılı yanıtlar işaretlendi.</p>}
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
            <div className="quiz-next">
              <select className="quiz-inp" value={kind} onChange={(e) => onKind(e.target.value as QuestionKind)}>
                <option value="abcd">Sonraki: ABCD</option>
                <option value="abcde">Sonraki: ABCDE</option>
                <option value="blank">Sonraki: boşluk</option>
              </select>
              <button type="button" className="quiz-start" onClick={onNext}>
                {room.quiz.questions.length >= room.quiz.plannedCount ? "Sonuçları göster" : "Sonraki soru"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
