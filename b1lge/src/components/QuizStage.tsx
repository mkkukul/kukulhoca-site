"use client";

import { useState } from "react";
import type { Choice, QuestionKind, RoomPublic } from "@/lib/types";

const SHAPE: Record<Choice, string> = { A: "▲", B: "◆", C: "●", D: "■", E: "★" };

function choicesFor(kind: QuestionKind): Choice[] {
  if (kind === "abcde") return ["A", "B", "C", "D", "E"];
  return ["A", "B", "C", "D"];
}

function remainOf(startedAt: number, timer: number, now: number) {
  if (timer <= 0) return null;
  return Math.max(0, timer - Math.floor((now - startedAt) / 1000));
}

export function QuizStage({
  room,
  now,
  teacher,
  host,
  phone,
  setup,
  count,
  timer,
  kind,
  onCount,
  onTimer,
  onKind,
  onStart,
  onAnswer,
  onText,
  onLock,
  onCorrect,
  onMark,
  onReveal,
  onNext,
  onFinish,
  onDismiss,
  onReset,
  onPublishTimes,
  onSettings,
  onPrompt,
}: {
  room: RoomPublic;
  now: number;
  teacher: boolean;
  host: boolean;
  phone: boolean;
  setup: boolean;
  count: number;
  timer: 0 | 30 | 60;
  kind: QuestionKind;
  onCount: (n: number) => void;
  onTimer: (n: 0 | 30 | 60) => void;
  onKind: (kind: QuestionKind) => void;
  onStart: () => void;
  onAnswer: (choice: Choice) => void;
  onText: (text: string) => void;
  onLock: () => void;
  onCorrect: (choice: Choice) => void;
  onMark: (participantId: string, accepted: boolean) => void;
  onReveal: () => void;
  onNext: () => void;
  onFinish: () => void;
  onDismiss: () => void;
  onReset: () => void;
  onPublishTimes: () => void;
  onSettings: (patch: Record<string, unknown>) => void;
  onPrompt: (prompt: string) => void;
}) {
  const question = room.quiz.questions[room.quiz.currentIndex];
  const remain = question ? remainOf(question.startedAt, question.timer, now) : null;
  const mine = question && room.you ? question.answers[room.you.id] : undefined;
  const [draft, setDraft] = useState("");
  const [prompt, setPrompt] = useState(question?.prompt || "");
  const [phoneOpen, setPhoneOpen] = useState(false);
  const choices = choicesFor(question?.kind || kind);
  const total = Math.max(1, room.studentCount);
  const answering = Boolean(room.quiz.active && question && !question.graded);

  if (setup && host && !room.quiz.active) {
    return (
      <div className="quiz-setup-card" data-pop>
        <h2>Canlı test</h2>
        <label>
          Soru sayısı
          <input className="quiz-inp" type="number" min={1} max={40} value={count} onChange={(e) => onCount(Number(e.target.value))} />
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
          Soru türü
          <select className="quiz-inp" value={kind} onChange={(e) => onKind(e.target.value as QuestionKind)}>
            <option value="abcd">ABCD</option>
            <option value="abcde">ABCDE</option>
            <option value="blank">Boşluk doldurma</option>
          </select>
        </label>
        <label>
          Podyum
          <select
            className="quiz-inp"
            value={room.quiz.podiumOn ? room.quiz.podiumMode : "off"}
            onChange={(e) => {
              const value = e.target.value;
              if (value === "off") onSettings({ podiumOn: false });
              else onSettings({ podiumOn: true, podiumMode: value });
            }}
          >
            <option value="each">Her soruda</option>
            <option value="every">Her N soruda</option>
            <option value="end">Yalnızca sonda</option>
            <option value="off">Kapalı</option>
          </select>
        </label>
        {room.quiz.podiumOn && room.quiz.podiumMode === "every" && (
          <label>
            Podyum sıklığı
            <input
              className="quiz-inp"
              type="number"
              min={1}
              max={20}
              value={room.quiz.podiumEvery}
              onChange={(e) => onSettings({ podiumEvery: Number(e.target.value) })}
            />
          </label>
        )}
        <p>Doğru yanıt önceden girilmez. Soruyu çözdükten sonra doğru şıkkı işaretlersiniz.</p>
        <button type="button" className="quiz-start" onClick={onStart}>
          Testi başlat
        </button>
        <button type="button" className="quiz-close" onClick={onDismiss}>
          Kapat
        </button>
      </div>
    );
  }

  if (!room.quiz.active && !room.quiz.showingBoard && !room.quiz.finished) return null;

  const tiles = question && question.kind !== "blank" && (
    <div className={`kahoot-grid ${choices.length === 5 ? "five" : ""}`}>
      {choices.map((choice) => {
        const n = room.distribution?.[choice] || 0;
        const pct = Math.round((n / total) * 100);
        const showStats = Boolean(room.distribution) && (host || question.locked);
        return (
          <button
            key={choice}
            type="button"
            className={`kahoot-tile ${choice} ${question.correct === choice ? "correct" : ""}`}
            disabled={host || Boolean(mine) || question.locked || (remain !== null && remain <= 0)}
            onClick={() => onAnswer(choice)}
          >
            <span className="kahoot-shape">{SHAPE[choice]}</span>
            <strong>{choice}</strong>
            {question.options[choice] ? <em>{question.options[choice]}</em> : null}
            {showStats && (
              <small>
                {n} öğrenci · %{pct}
              </small>
            )}
          </button>
        );
      })}
    </div>
  );

  const hostControls = host && question && (
    <div className="quiz-host">
      <span>
        {room.markedCount}/{room.studentCount} öğrenci cevapladı
      </span>
      <button type="button" onClick={onLock}>
        Cevapları kilitle
      </button>
      {question.kind !== "blank" && (
        <label className="correct-pick">
          Doğru şıkkı seç
          <select
            className="quiz-inp"
            defaultValue=""
            onChange={(event) => {
              const choice = event.target.value as Choice;
              if (choice) onCorrect(choice);
            }}
          >
            <option value="">Şık</option>
            {choices.map((choice) => (
              <option key={choice} value={choice}>
                {choice}
              </option>
            ))}
          </select>
        </label>
      )}
      {question.kind === "blank" && (
        <button type="button" onClick={onReveal}>
          Sonuçları göster
        </button>
      )}
      <button type="button" onClick={() => onSettings({ presentation: room.quiz.presentation === "full" ? "mini" : "full" })}>
        {room.quiz.presentation === "full" ? "Ders görünümü" : "Tam ekran"}
      </button>
      <button type="button" onClick={onPublishTimes}>
        {room.quiz.timesPublished ? "Süreleri gizle" : "Süreleri yayınla"}
      </button>
      <button
        type="button"
        onClick={() => {
          if (window.confirm("Skorlar ve süreler sıfırlansın mı?")) onReset();
        }}
      >
        Skoru sıfırla
      </button>
      <button type="button" onClick={room.quiz.finished ? onDismiss : onFinish}>
        {room.quiz.finished ? "Testi kapat" : "Testi bitir"}
      </button>
    </div>
  );

  const results = room.scoreReveal && (
    <div className={`quiz-results ${room.showPodium ? "podium-on" : ""}`}>
      {room.showPodium ? (
        <div className="podium">
          {room.scores.slice(0, 3).map((row, index) => (
            <div key={row.id} className={`podium-step p${index + 1}`}>
              <span className="podium-avatar">{row.name.slice(0, 1)}</span>
              <strong>
                {index + 1}. {row.name}
              </strong>
              <em>{row.score} p</em>
            </div>
          ))}
          <div className="confetti" aria-hidden>
            {Array.from({ length: 18 }, (_, i) => (
              <i key={i} style={{ left: `${(i * 17) % 100}%`, animationDelay: `${i * 40}ms` }} />
            ))}
          </div>
        </div>
      ) : (
        <div className="top3-box">
          <strong>İlk 3</strong>
          {room.scores.slice(0, 3).map((row) => (
            <span key={row.id}>
              {row.rank}. {row.name} · {row.score}
            </span>
          ))}
        </div>
      )}
      <div className="award-row">
        {room.awards.climber && (
          <div className="award-card">
            <span>En çok yükselen</span>
            <strong>{room.awards.climber.name}</strong>
            <em>+{room.awards.climber.rankGain} sıra</em>
          </div>
        )}
        {room.awards.scorer && (
          <div className="award-card">
            <span>En çok puan kazanan</span>
            <strong>{room.awards.scorer.name}</strong>
            <em>+{room.awards.scorer.delta}</em>
          </div>
        )}
      </div>
      {teacher && (
        <ol className="rank-list">
          {room.scores.map((row) => (
            <li key={row.id}>
              <span className="podium-avatar">{row.name.slice(0, 1)}</span>
              {row.rank}. {row.name}
              <b>{row.score} p</b>
              <em>+{row.delta}</em>
            </li>
          ))}
        </ol>
      )}
      {room.answerTimes && (
        <ul className="time-list">
          {room.answerTimes
            .filter((row) => !question || row.question === question.index + 1)
            .map((row) => (
              <li key={`${row.question}-${row.id}`}>
                {row.name}: {(row.ms / 1000).toFixed(1)} sn
              </li>
            ))}
        </ul>
      )}
      {host && !room.quiz.finished && (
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
  );

  if (phone && !host && answering && question) {
    const open = phoneOpen || Boolean(mine);
    return (
      <div className={`phone-quiz ${open ? "open" : ""}`} data-pop>
        {!open && (
          <button type="button" className="phone-quiz-card" onClick={() => setPhoneOpen(true)}>
            <strong>Canlı test · Soru {question.index + 1}/{room.quiz.plannedCount}</strong>
            <span>Cevapla</span>
          </button>
        )}
        {open && (
          <div className="phone-quiz-full">
            <div className="kahoot-head">
              <span>
                Canlı test · Soru {question.index + 1}/{room.quiz.plannedCount}
              </span>
              {remain !== null && (
                <div className="count-ring" style={{ ["--p" as string]: `${(remain / Math.max(1, question.timer || 1)) * 100}%` }}>
                  {remain}
                </div>
              )}
            </div>
            {remain !== null && remain <= 10 && remain > 0 && <p className="time-warn">Süre doluyor! Lütfen seçeneği işaretleyin</p>}
            {question.snapshot ? <img src={question.snapshot} alt="" /> : null}
            {question.prompt ? <h2>{question.prompt}</h2> : null}
            {question.kind === "blank" ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!mine) onText(draft);
                }}
              >
                <input className="quiz-inp" value={mine?.text || draft} onChange={(e) => setDraft(e.target.value)} maxLength={80} disabled={Boolean(mine) || question.locked} />
                <button type="submit" className="quiz-start" disabled={Boolean(mine) || question.locked}>
                  Gönder
                </button>
              </form>
            ) : (
              tiles
            )}
            {mine && <p>Yanıtınız alındı.</p>}
          </div>
        )}
      </div>
    );
  }

  if (room.quiz.presentation !== "full" && (answering || room.quiz.showingBoard || room.quiz.finished)) {
    return (
      <div className="mini-quiz" data-pop>
        <header>
          <strong>
            Canlı test · Soru {(question?.index ?? 0) + 1}/{room.quiz.plannedCount}
          </strong>
          {remain !== null && <span>{remain} sn</span>}
        </header>
        <p>
          {room.markedCount}/{room.studentCount} cevapladı
        </p>
        {question?.kind === "blank" && !host ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!mine) onText(draft);
            }}
          >
            <input className="quiz-inp" value={mine?.text || draft} onChange={(e) => setDraft(e.target.value)} maxLength={80} disabled={Boolean(mine)} />
            <button type="submit" className="quiz-start">
              Gönder
            </button>
          </form>
        ) : (
          <div className="mini-choices">
            {choices.map((choice) => (
              <button key={choice} type="button" className={`mini-choice ${choice}`} disabled={host || Boolean(mine) || Boolean(question?.locked)} onClick={() => onAnswer(choice)}>
                {SHAPE[choice]} {choice}
              </button>
            ))}
          </div>
        )}
        {mine?.choice && <p>Yanıtınız: {mine.choice}</p>}
        {hostControls}
      </div>
    );
  }

  return (
    <div className="kahoot" data-pop>
      <div className="kahoot-head">
        <span>
          Canlı test · Soru {(question?.index ?? 0) + 1} / {room.quiz.plannedCount}
        </span>
        {answering && remain !== null && (
          <div className="count-ring" style={{ ["--p" as string]: `${(remain / Math.max(1, question?.timer || 1)) * 100}%` }}>
            {remain}
          </div>
        )}
        {answering && (
          <span>
            {room.markedCount}/{room.studentCount} öğrenci cevapladı
          </span>
        )}
      </div>
      {answering && question && (
        <div className="kahoot-question">
          {question.snapshot ? <img src={question.snapshot} alt="" /> : null}
          {host ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                onPrompt(prompt);
              }}
            >
              <input className="quiz-inp" value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Soru metni (isteğe bağlı)" maxLength={240} />
              <button type="submit" className="quiz-close">
                Kaydet
              </button>
            </form>
          ) : (
            question.prompt && <h2>{question.prompt}</h2>
          )}
          {question.kind === "blank" && !host ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!mine) onText(draft);
              }}
            >
              <input className="quiz-inp" value={mine?.text || draft} onChange={(e) => setDraft(e.target.value)} maxLength={80} disabled={Boolean(mine) || question.locked} />
              <button type="submit" className="quiz-start">
                Gönder
              </button>
            </form>
          ) : (
            tiles
          )}
          {question.kind === "blank" && host && (
            <div className="board-list">
              {Object.entries(question.answers).map(([id, answer]) => (
                <label key={id} className="board-row">
                  <span>
                    {room.participants.find((item) => item.id === id)?.name || "Öğrenci"}: {answer.text}
                  </span>
                  <input type="checkbox" checked={Boolean(answer.accepted)} onChange={(e) => onMark(id, e.target.checked)} />
                </label>
              ))}
            </div>
          )}
        </div>
      )}
      {answering && hostControls}
      {!answering && host && (
        <div className="quiz-host">
          <button type="button" onClick={() => onSettings({ presentation: "mini" })}>
            Ders görünümü
          </button>
          <button type="button" onClick={onPublishTimes}>
            {room.quiz.timesPublished ? "Süreleri gizle" : "Süreleri yayınla"}
          </button>
          <button
            type="button"
            onClick={() => {
              if (window.confirm("Skorlar ve süreler sıfırlansın mı?")) onReset();
            }}
          >
            Skoru sıfırla
          </button>
          <button type="button" onClick={onDismiss}>
            Testi kapat
          </button>
        </div>
      )}
      {results}
      {teacher && room.scoreReveal && (
        <aside className="score-rail">
          <strong>Canlı skor</strong>
          {room.scores.map((row) => (
            <div key={row.id}>
              <span className="podium-avatar">{row.name.slice(0, 1)}</span>
              <span>
                {row.rank}. {row.name}
              </span>
              <b>{row.score}</b>
              <em>+{row.delta}</em>
            </div>
          ))}
        </aside>
      )}
    </div>
  );
}
