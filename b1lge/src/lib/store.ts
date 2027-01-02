import { hashPin, newId, realtimeConfigured } from "./auth";
import { clamp01, cleanChat, cleanName } from "./sanitize";
import {
  CHOICES,
  MAX_STUDENTS,
  type ChatMode,
  type Choice,
  type Participant,
  type PodiumMode,
  type PresenterLayout,
  type QuestionKind,
  type QuizQuestion,
  type Role,
  type RoomPublic,
  type ScoreRow,
  type Stroke,
  type TimerOption,
  type ViewMode,
} from "./types";

type Listener = (payload: string) => void;

export type OwnedSession = { id: string; participantId: string; at: number };

export type Room = {
  id: string;
  alias: string;
  lessonTitle: string;
  frozenFrame: string | null;
  focusRunning: boolean;
  focusEndsAt: number | null;
  focusRemainingMs: number;
  demo: boolean;
  ended: boolean;
  pinHash: string | null;
  locked: boolean;
  live: boolean;
  waitingRoom: boolean;
  chatMode: ChatMode;
  muteAll: boolean;
  studentsCannotUnmute: boolean;
  studentsCannotCamera: boolean;
  inviteCode: string;
  classPen: boolean;
  stageMode: "screen" | "board";
  boardMode: "light" | "dark" | "grid";
  boardOpen: boolean;
  boardRev: number;
  boardPages: Stroke[][];
  boardPage: number;
  redo: Stroke[];
  eraseUndo: { actorId: string; page: number; at: number; strokes: Stroke[] }[];
  screenSharing: boolean;
  viewMode: ViewMode;
  viewForced: boolean;
  presenterLayout: PresenterLayout;
  startedAt: number;
  teacherId: string;
  teacherToken: string;
  coachId: string | null;
  participants: Map<string, Participant>;
  banned: Set<string>;
  removed: Set<string>;
  identities: Map<string, string>;
  teacherGoneAt: number | null;
  strokes: Stroke[];
  chat: RoomPublic["chat"];
  quiz: RoomPublic["quiz"];
  reactions: RoomPublic["reactions"];
  lasers: RoomPublic["lasers"];
  cursors: RoomPublic["cursors"];
  captions: RoomPublic["captions"];
  listeners: Map<string, Set<Listener>>;
  demoTimers: ReturnType<typeof setTimeout>[];
  lastActiveAt: number;
  sessionCreates: Map<string, number>;
  ownedSessions: OwnedSession[];
};

const MAX_ROOMS = 80;
const ROOM_IDLE_MS = 6 * 60 * 60 * 1000;
const ROOM_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const MAX_SESSION_CREATES = 40;
const SESSION_OWNER_TTL_MS = 2 * 60 * 60 * 1000;
const TEACHER_GRACE_MS = 60_000;
const ENDED_KEEP_MS = 10 * 60 * 1000;

function rooms(): Map<string, Room> {
  const g = globalThis as typeof globalThis & { __61lgeRooms?: Map<string, Room> };
  if (!g.__61lgeRooms) g.__61lgeRooms = new Map();
  return g.__61lgeRooms;
}

function coachIndex(): Map<string, string> {
  const g = globalThis as typeof globalThis & { __61lgeCoaches?: Map<string, string> };
  if (!g.__61lgeCoaches) g.__61lgeCoaches = new Map();
  return g.__61lgeCoaches;
}

function inviteIndex(): Map<string, string> {
  const g = globalThis as typeof globalThis & { __61lgeInvites?: Map<string, string> };
  if (!g.__61lgeInvites) g.__61lgeInvites = new Map();
  return g.__61lgeInvites;
}

const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function newInviteCode(): string {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    let code = "";
    for (let i = 0; i < 6; i += 1) code += INVITE_ALPHABET[Math.floor(Math.random() * INVITE_ALPHABET.length)];
    if (!inviteIndex().has(code)) return code;
  }
  return newId(6).toUpperCase().replace(/[^A-Z0-9]/g, "X").slice(0, 6);
}

function bindInvite(room: Room) {
  if (!room.inviteCode) room.inviteCode = newInviteCode();
  inviteIndex().set(room.inviteCode, room.id);
}

function emptyQuiz(): RoomPublic["quiz"] {
  return {
    active: false,
    finished: false,
    speedBonus: true,
    plannedCount: 5,
    questions: [],
    archive: [],
    currentIndex: 0,
    showingBoard: false,
    presentation: "mini",
    podiumOn: true,
    podiumMode: "each",
    podiumEvery: 2,
    timesPublished: false,
  };
}

function newAlias(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const part = () => Array.from({ length: 3 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
  return `${part()}-${part()}`;
}

function cleanFrame(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (!value.startsWith("data:image/jpeg;base64,")) return null;
  if (value.length > 450_000) return null;
  return value;
}

function makeParticipant(id: string, name: string, role: Role, simulated = false): Participant {
  return {
    id,
    name,
    role,
    admitted: role === "teacher" || simulated,
    muted: role === "student",
    cameraOff: false,
    handRaised: false,
    handAt: null,
    canDraw: role === "teacher",
    canQuiz: false,
    pinned: role === "teacher",
    speaking: false,
    micRequest: false,
    cameraRequest: false,
    simulated,
    joinedAt: Date.now(),
    publishSessionId: null,
    tracks: {},
  };
}

function unbindCoach(room: Room) {
  if (room.coachId && coachIndex().get(room.coachId) === room.id) coachIndex().delete(room.coachId);
}

function dropRoom(room: Room) {
  for (const timer of room.demoTimers) clearTimeout(timer);
  unbindCoach(room);
  if (room.inviteCode && inviteIndex().get(room.inviteCode) === room.id) inviteIndex().delete(room.inviteCode);
  rooms().delete(room.id);
}

function currentStrokes(room: Room): Stroke[] {
  if (!room.boardPages.length) room.boardPages = [[]];
  if (room.boardPage < 0 || room.boardPage >= room.boardPages.length) room.boardPage = 0;
  room.strokes = room.boardPages[room.boardPage];
  return room.strokes;
}

export function sweepRooms() {
  const now = Date.now();
  for (const room of rooms().values()) {
    const idle = now - room.lastActiveAt > ROOM_IDLE_MS;
    const expired = now - room.startedAt > ROOM_MAX_AGE_MS;
    const endedDone = room.ended && now - room.lastActiveAt > ENDED_KEEP_MS;
    if (idle || expired || endedDone) dropRoom(room);
  }
}

export function getRoom(roomId: string): Room | undefined {
  sweepRooms();
  const room = rooms().get(roomId);
  if (!room) return undefined;
  if (!room.ended) room.lastActiveAt = Date.now();
  return room;
}

export function createRoom(
  teacherName: string,
  pin: string,
  opts?: { id?: string; coachId?: string | null },
): { room: Room; teacher: Participant } | null {
  sweepRooms();
  if (rooms().size >= MAX_ROOMS) return null;
  const id = opts?.id || newId(16);
  if (rooms().has(id)) return null;
  const teacher = makeParticipant(newId(12), cleanName(teacherName), "teacher");
  teacher.admitted = true;
  teacher.muted = false;
  const room: Room = {
    id,
    alias: newAlias(),
    lessonTitle: "Canlı ders",
    frozenFrame: null,
    focusRunning: false,
    focusEndsAt: null,
    focusRemainingMs: 25 * 60 * 1000,
    demo: !realtimeConfigured(),
    ended: false,
    pinHash: pin ? hashPin(id, pin) : null,
    locked: false,
    live: false,
    waitingRoom: true,
    chatMode: "open",
    muteAll: false,
    studentsCannotUnmute: false,
    studentsCannotCamera: false,
    inviteCode: newInviteCode(),
    classPen: false,
    stageMode: "board",
    boardMode: "light",
    boardOpen: false,
    boardRev: 0,
    boardPages: [[]],
    boardPage: 0,
    redo: [],
    eraseUndo: [],
    screenSharing: false,
    viewMode: "gallery",
    viewForced: false,
    presenterLayout: "content",
    startedAt: Date.now(),
    teacherId: teacher.id,
    teacherToken: newId(24),
    coachId: opts?.coachId || null,
    participants: new Map([[teacher.id, teacher]]),
    banned: new Set(),
    removed: new Set(),
    identities: new Map(),
    teacherGoneAt: null,
    strokes: [],
    chat: [],
    quiz: emptyQuiz(),
    reactions: [],
    lasers: [],
    cursors: [],
    captions: [],
    listeners: new Map(),
    demoTimers: [],
    lastActiveAt: Date.now(),
    sessionCreates: new Map(),
    ownedSessions: [],
  };
  room.strokes = room.boardPages[0];
  rooms().set(id, room);
  if (room.coachId) coachIndex().set(room.coachId, id);
  bindInvite(room);
  return { room, teacher };
}

export function findInviteRoom(code: string): Room | undefined {
  sweepRooms();
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(normalized)) return undefined;
  const id = inviteIndex().get(normalized);
  if (!id) return undefined;
  const room = rooms().get(id);
  if (!room || room.ended) {
    inviteIndex().delete(normalized);
    return undefined;
  }
  room.lastActiveAt = Date.now();
  return room;
}

export function findCoachRoom(coachId: string): Room | undefined {
  sweepRooms();
  const id = coachIndex().get(coachId);
  if (!id) return undefined;
  const room = rooms().get(id);
  if (!room || room.ended) {
    coachIndex().delete(coachId);
    return undefined;
  }
  room.lastActiveAt = Date.now();
  return room;
}

export function setRoomLive(roomId: string, live: boolean): boolean {
  const room = getRoom(roomId);
  if (!room || room.ended) return false;
  room.live = live;
  room.lastActiveAt = Date.now();
  broadcast(room);
  return true;
}

export function ensureCoachRoom(name: string, coachId: string): { room: Room; teacher: Participant; created: boolean } | null {
  const existing = findCoachRoom(coachId);
  if (existing) {
    let teacher = existing.participants.get(existing.teacherId);
    if (!teacher) {
      teacher = makeParticipant(existing.teacherId, cleanName(name), "teacher");
      teacher.admitted = true;
      teacher.muted = false;
      existing.participants.set(teacher.id, teacher);
    } else {
      teacher.name = cleanName(name);
      teacher.admitted = true;
      teacher.role = "teacher";
    }
    return { room: existing, teacher, created: false };
  }
  const created = createRoom(name, "", { coachId });
  if (!created) return null;
  return { ...created, created: true };
}

function studentCount(room: Room): number {
  let n = 0;
  for (const p of room.participants.values()) if (p.role === "student") n += 1;
  return n;
}

function currentQuestion(room: Room): QuizQuestion | undefined {
  return room.quiz.questions[room.quiz.currentIndex];
}

function scheduleDemoAnswers(room: Room) {
  const question = currentQuestion(room);
  if (!question || question.locked) return;
  const students = [...room.participants.values()].filter((p) => p.simulated && p.admitted);
  students.forEach((student, index) => {
    const timer = setTimeout(() => {
      const live = currentQuestion(room);
      if (!live || live.id !== question.id || live.locked) return;
      if (live.answers[student.id]) return;
      if (live.kind === "blank") live.answers[student.id] = { text: `yanıt ${index + 1}`, at: Date.now() };
      else {
        const pool = live.kind === "abcde" ? CHOICES : CHOICES.slice(0, 4);
        live.answers[student.id] = { choice: pool[(index + live.index) % pool.length], at: Date.now() };
      }
      broadcast(room);
    }, 700 + index * 450);
    room.demoTimers.push(timer);
  });
}

export function publicRoom(room: Room, viewerId: string | null): RoomPublic {
  const viewer = viewerId ? room.participants.get(viewerId) : undefined;
  const isTeacher = viewer?.role === "teacher";
  const participants = [...room.participants.values()]
    .filter((p) => p.admitted || isTeacher || p.id === viewerId)
    .map((p) => ({ ...p, tracks: { ...p.tracks } }));
  const waiting = isTeacher
    ? [...room.participants.values()]
        .filter((p) => p.role === "student" && !p.admitted)
        .map((p) => ({ id: p.id, name: p.name, joinedAt: p.joinedAt }))
    : [];

  const quiz = structuredClone(room.quiz);
  const quizHost = Boolean(isTeacher || viewer?.canQuiz);
  const stripAnswers = (question: QuizQuestion) => {
    const mine = viewerId ? question.answers[viewerId] : undefined;
    question.answers = mine && viewerId ? { [viewerId]: mine } : {};
    if (!question.graded) question.correct = null;
  };
  if (!quizHost) {
    for (const question of quiz.questions) stripAnswers(question);
    for (const question of quiz.archive) stripAnswers(question);
  } else if (!isTeacher) {
    for (const question of quiz.questions) {
      if (!question.graded) question.correct = null;
    }
  }

  const chat =
    room.chatMode === "closed" && !isTeacher
      ? []
      : room.chat.filter((message) => {
          if (isTeacher || room.chatMode === "open") return true;
          return message.role === "teacher" || message.authorId === viewerId;
        });

  const question = currentQuestion(room);
  const revealed = Boolean(question?.locked && question.graded) || Boolean(!room.quiz.active && room.quiz.finished && lastGraded(room));
  let distribution: RoomPublic["distribution"] = null;
  if (question && question.kind !== "blank" && (quizHost || question.locked)) {
    distribution = { A: 0, B: 0, C: 0, D: 0, E: 0 };
    for (const answer of Object.values(question.answers)) {
      if (answer.choice) distribution[answer.choice] = (distribution[answer.choice] || 0) + 1;
    }
  }
  const board = revealed ? scoreboard(room) : [];
  const visibleScores = isTeacher ? board : board.slice(0, 3);
  const answeredIndex = question ? question.index + 1 : room.quiz.questions.length;
  const showPodium = Boolean(
    revealed &&
      room.quiz.podiumOn &&
      (room.quiz.podiumMode === "end"
        ? room.quiz.finished
        : room.quiz.podiumMode === "every"
          ? answeredIndex % Math.max(1, room.quiz.podiumEvery) === 0 || room.quiz.finished
          : true),
  );
  const timesVisible = Boolean(isTeacher || room.quiz.timesPublished);

  const strokes = currentStrokes(room);

  return {
    id: room.id,
    alias: room.alias,
    lessonTitle: room.lessonTitle,
    frozenFrame: room.frozenFrame,
    focus: {
      running: room.focusRunning,
      endsAt: room.focusEndsAt,
      remainingMs: room.focusRunning && room.focusEndsAt ? Math.max(0, room.focusEndsAt - Date.now()) : room.focusRemainingMs,
      durationMs: 25 * 60 * 1000,
    },
    demo: room.demo,
    ended: room.ended,
    locked: room.locked,
    waitingRoom: room.waitingRoom,
    hasPin: Boolean(room.pinHash),
    chatMode: room.chatMode,
    muteAll: room.muteAll,
    studentsCannotUnmute: room.studentsCannotUnmute,
    studentsCannotCamera: room.studentsCannotCamera,
    inviteCode: isTeacher ? room.inviteCode : "",
    classPen: room.classPen,
    stageMode: room.stageMode,
    boardMode: room.boardMode,
    boardOpen: room.boardOpen,
    boardRev: room.boardRev,
    boardPage: room.boardPage,
    boardPageCount: room.boardPages.length,
    screenSharing: room.screenSharing,
    viewMode: room.viewMode,
    viewForced: room.viewForced,
    presenterLayout: room.presenterLayout,
    startedAt: room.startedAt,
    teacherId: room.teacherId,
    coachId: room.coachId,
    participants,
    waiting,
    strokes,
    chat,
    quiz,
    reactions: room.reactions.filter((r) => Date.now() - r.at < 8000),
    lasers: room.lasers.filter((l) => Date.now() - l.at < 1500),
    cursors: room.cursors.filter((c) => Date.now() - c.at < 2500),
    captions: room.captions.filter((c) => Date.now() - c.at < 12000),
    you: viewer
      ? { id: viewer.id, role: viewer.role, admitted: viewer.admitted, name: viewer.name }
      : null,
    kicked: Boolean(viewerId && room.removed.has(viewerId) && !viewer),
    scores: visibleScores,
    scoreReveal: revealed,
    showPodium,
    awards: revealed
      ? {
          climber: [...board].sort((a, b) => b.rankGain - a.rankGain || b.delta - a.delta)[0] || null,
          scorer: [...board].sort((a, b) => b.delta - a.delta || a.rank - b.rank)[0] || null,
        }
      : { climber: null, scorer: null },
    answerTimes: timesVisible ? answerTimes(room) : null,
    distribution,
    markedCount: question ? Object.keys(question.answers).length : 0,
    studentCount: [...room.participants.values()].filter((p) => p.role === "student" && p.admitted).length,
  };
}

export function takeSessionSlot(room: Room, participantId: string): boolean {
  const used = room.sessionCreates.get(participantId) || 0;
  if (used >= MAX_SESSION_CREATES) return false;
  room.sessionCreates.set(participantId, used + 1);
  room.lastActiveAt = Date.now();
  return true;
}

export function rememberSession(room: Room, participantId: string, sessionId: string) {
  const now = Date.now();
  room.ownedSessions = room.ownedSessions.filter((item) => now - item.at < SESSION_OWNER_TTL_MS);
  room.ownedSessions.push({ id: sessionId, participantId, at: now });
  if (room.ownedSessions.length > 80) room.ownedSessions.splice(0, room.ownedSessions.length - 80);
}

export function sessionOwner(room: Room, sessionId: string): string | null {
  const now = Date.now();
  const owned = room.ownedSessions.find((item) => item.id === sessionId && now - item.at < SESSION_OWNER_TTL_MS);
  if (owned) return owned.participantId;
  for (const person of room.participants.values()) {
    if (person.publishSessionId === sessionId) return person.id;
  }
  return null;
}

export function broadcast(room: Room) {
  room.lastActiveAt = Date.now();
  for (const [pid, set] of room.listeners) {
    const payload = `data: ${JSON.stringify(publicRoom(room, pid))}\n\n`;
    for (const listener of set) listener(payload);
  }
}

function graceClock() {
  const g = globalThis as typeof globalThis & { __61lgeGrace?: { timer: ReturnType<typeof setTimeout> | null } };
  if (!g.__61lgeGrace) g.__61lgeGrace = { timer: null };
  return g.__61lgeGrace;
}

function onWorkers() {
  return typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
}

export function teacherGraceDeadline(): number | null {
  let due: number | null = null;
  for (const room of rooms().values()) {
    if (room.ended || !room.teacherGoneAt) continue;
    const at = room.teacherGoneAt + TEACHER_GRACE_MS;
    if (due == null || at < due) due = at;
  }
  return due;
}

export function endLesson(room: Room) {
  if (room.ended) return;
  room.ended = true;
  room.locked = true;
  room.chatMode = "closed";
  room.teacherGoneAt = null;
  room.screenSharing = false;
  broadcast(room);
  scheduleLocalGrace();
}

export function endAbandonedLessons(): boolean {
  const now = Date.now();
  let changed = false;
  for (const room of rooms().values()) {
    if (room.ended || !room.teacherGoneAt) continue;
    const live = room.listeners.get(room.teacherId);
    if (live && live.size > 0) {
      room.teacherGoneAt = null;
      continue;
    }
    if (now - room.teacherGoneAt >= TEACHER_GRACE_MS) {
      endLesson(room);
      changed = true;
    }
  }
  scheduleLocalGrace();
  return changed;
}

function scheduleLocalGrace() {
  if (onWorkers()) return;
  const clock = graceClock();
  if (clock.timer) clearTimeout(clock.timer);
  const due = teacherGraceDeadline();
  if (!due) {
    clock.timer = null;
    return;
  }
  clock.timer = setTimeout(() => {
    endAbandonedLessons();
  }, Math.max(250, due - Date.now()));
}

export function subscribe(room: Room, participantId: string, listener: Listener): () => void {
  let set = room.listeners.get(participantId);
  if (!set) {
    set = new Set();
    room.listeners.set(participantId, set);
  }
  set.add(listener);
  if (participantId === room.teacherId) {
    room.teacherGoneAt = null;
    scheduleLocalGrace();
  }
  listener(`data: ${JSON.stringify(publicRoom(room, participantId))}\n\n`);
  return () => {
    set?.delete(listener);
    if (set && set.size === 0) room.listeners.delete(participantId);
    if (participantId === room.teacherId && !room.ended) {
      const left = room.listeners.get(room.teacherId);
      if (!left || left.size === 0) {
        room.teacherGoneAt = Date.now();
        scheduleLocalGrace();
      }
    }
  };
}

export function joinStudent(
  room: Room,
  participantId: string,
  name: string,
  pin: string,
  opts?: { trusted?: boolean; muted?: boolean; cameraOff?: boolean; identity?: string },
): { ok: true; participant: Participant } | { ok: false; status: number; error: string } {
  if (room.ended) {
    return { ok: false, status: 404, error: "Bu ders sonlandırıldı." };
  }
  const identity = String(opts?.identity || participantId);
  if (room.banned.has(participantId) || room.banned.has(identity)) {
    return { ok: false, status: 403, error: "Bu odaya girişiniz engellendi." };
  }
  const existing = room.participants.get(participantId);
  if (existing) {
    room.identities.set(participantId, identity);
    room.removed.delete(participantId);
    return { ok: true, participant: existing };
  }
  if (room.locked) {
    return { ok: false, status: 403, error: "Oda kilitli. Yeni katılımcı alınmıyor." };
  }
  if (room.pinHash && hashPin(room.id, pin) !== room.pinHash) {
    return { ok: false, status: 403, error: "Oda şifresi hatalı." };
  }
  if (studentCount(room) >= MAX_STUDENTS) {
    return { ok: false, status: 409, error: "Oda dolu. En fazla 10 öğrenci katılabilir." };
  }
  const participant = makeParticipant(participantId, cleanName(name), "student");
  participant.admitted = Boolean(opts?.trusted) || !room.waitingRoom;
  participant.canDraw = room.classPen;
  if (typeof opts?.muted === "boolean") participant.muted = opts.muted;
  if (typeof opts?.cameraOff === "boolean") participant.cameraOff = opts.cameraOff;
  if (room.muteAll) participant.muted = true;
  room.participants.set(participant.id, participant);
  room.identities.set(participant.id, identity);
  room.removed.delete(participant.id);
  broadcast(room);
  return { ok: true, participant };
}

function requireTeacher(room: Room, actor: Participant): string | null {
  if (actor.role !== "teacher" || actor.id !== room.teacherId) return "Bu işlem yalnızca öğretmene açıktır.";
  return null;
}

function requireQuizHost(room: Room, actor: Participant): string | null {
  if (actor.role === "teacher" && actor.id === room.teacherId) return null;
  if (actor.role === "student" && actor.admitted && actor.canQuiz) return null;
  return "Test yetkiniz yok.";
}

function lastGraded(room: Room): boolean {
  const all = [...room.quiz.archive, ...room.quiz.questions];
  const last = all[all.length - 1];
  return Boolean(last?.graded);
}

function answerTimes(room: Room): RoomPublic["answerTimes"] {
  const rows: NonNullable<RoomPublic["answerTimes"]> = [];
  for (const question of [...room.quiz.archive, ...room.quiz.questions]) {
    for (const [id, answer] of Object.entries(question.answers)) {
      const person = room.participants.get(id);
      rows.push({
        question: question.index + 1,
        id,
        name: person?.name || "Öğrenci",
        ms: Math.max(0, answer.at - question.startedAt),
        choice: answer.choice,
        text: answer.text,
      });
    }
  }
  return rows;
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function hitsStroke(stroke: Stroke, x: number, y: number) {
  const radius = stroke.tool === "highlighter" ? 0.045 : 0.032;
  const pts = stroke.points;
  if (!pts.length) return false;
  if (stroke.tool === "text" || stroke.tool === "stamp") {
    const origin = pts[0];
    const width = stroke.tool === "text" ? Math.min(0.62, Math.max(0.05, (stroke.text?.length || 1) * 0.016)) : 0.055;
    const height = stroke.tool === "text" ? 0.06 : 0.065;
    const inBox = x >= origin.x - 0.016 && x <= origin.x + width && y <= origin.y + 0.018 && y >= origin.y - height;
    return inBox || Math.hypot(origin.x - x, origin.y - y) <= radius;
  }
  if (stroke.tool === "rect") {
    const a = pts[0];
    const b = pts[pts.length - 1];
    const left = Math.min(a.x, b.x);
    const right = Math.max(a.x, b.x);
    const top = Math.min(a.y, b.y);
    const bottom = Math.max(a.y, b.y);
    return (
      distToSegment(x, y, left, top, right, top) <= radius ||
      distToSegment(x, y, right, top, right, bottom) <= radius ||
      distToSegment(x, y, right, bottom, left, bottom) <= radius ||
      distToSegment(x, y, left, bottom, left, top) <= radius
    );
  }
  if (stroke.tool === "ellipse") {
    const a = pts[0];
    const b = pts[pts.length - 1];
    const cx = (a.x + b.x) / 2;
    const cy = (a.y + b.y) / 2;
    const rx = Math.max(0.012, Math.abs(b.x - a.x) / 2);
    const ry = Math.max(0.012, Math.abs(b.y - a.y) / 2);
    let best = Infinity;
    for (let i = 0; i < 48; i += 1) {
      const t = (i / 48) * Math.PI * 2;
      best = Math.min(best, Math.hypot(x - (cx + Math.cos(t) * rx), y - (cy + Math.sin(t) * ry)));
    }
    return best <= radius;
  }
  if (pts.length === 1) return Math.hypot(pts[0].x - x, pts[0].y - y) <= radius;
  for (let i = 1; i < pts.length; i += 1) {
    if (distToSegment(x, y, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y) <= radius) return true;
  }
  return false;
}

function canDraw(room: Room, actor: Participant): boolean {
  if (actor.role === "teacher") return true;
  return actor.admitted && actor.canDraw;
}

function syncClassPen(room: Room) {
  const students = [...room.participants.values()].filter((p) => p.role === "student" && p.admitted);
  room.classPen = students.length > 0 && students.every((p) => p.canDraw);
}

function roomHasContent(room: Room) {
  return room.screenSharing || room.boardOpen || Boolean(room.frozenFrame);
}

function syncAutoView(room: Room) {
  if (room.viewForced) return;
  room.viewMode = roomHasContent(room) ? "side" : "gallery";
}

function mapAllStrokes(room: Room, fn: (stroke: Stroke) => boolean) {
  room.boardPages = room.boardPages.map((page) => page.filter(fn));
  currentStrokes(room);
}

export function applyAction(
  room: Room,
  actor: Participant,
  action: Record<string, unknown>,
): { ok: true } | { ok: false; status: number; error: string } {
  const type = String(action.type || "");
  if (!room.eraseUndo) room.eraseUndo = [];

  if (type === "admit" || type === "admitAll" || type === "reject") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    if (type === "admitAll") {
      for (const p of room.participants.values()) {
        if (p.role === "student" && !p.admitted) {
          p.admitted = true;
          if (room.classPen) p.canDraw = true;
        }
      }
    } else {
      const target = room.participants.get(String(action.participantId || ""));
      if (!target || target.role !== "student") return { ok: false, status: 404, error: "Öğrenci bulunamadı." };
      if (type === "admit") {
        target.admitted = true;
        if (room.classPen) target.canDraw = true;
      } else room.participants.delete(target.id);
    }
    syncClassPen(room);
    broadcast(room);
    return { ok: true };
  }

  if (type === "lock") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    room.locked = Boolean(action.locked);
    broadcast(room);
    return { ok: true };
  }

  if (type === "waitingRoom") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    room.waitingRoom = Boolean(action.enabled);
    broadcast(room);
    return { ok: true };
  }

  if (type === "kick") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    const target = room.participants.get(String(action.participantId || ""));
    if (!target || target.role === "teacher") return { ok: false, status: 404, error: "Katılımcı bulunamadı." };
    const identity = room.identities.get(target.id) || target.id;
    room.removed.add(target.id);
    room.participants.delete(target.id);
    room.identities.delete(target.id);
    if (action.ban) {
      room.banned.add(target.id);
      room.banned.add(identity);
    }
    broadcast(room);
    return { ok: true };
  }

  if (type === "leave") {
    if (actor.role === "teacher") {
      endLesson(room);
      return { ok: true };
    }
    room.participants.delete(actor.id);
    room.identities.delete(actor.id);
    broadcast(room);
    return { ok: true };
  }

  if (type === "end") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    endLesson(room);
    return { ok: true };
  }

  if (type === "muteAll") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    room.muteAll = true;
    for (const p of room.participants.values()) {
      if (p.role === "student") {
        p.muted = true;
        p.micRequest = false;
      }
    }
    broadcast(room);
    return { ok: true };
  }

  if (type === "studentsCannotUnmute") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    room.studentsCannotUnmute = Boolean(action.enabled);
    broadcast(room);
    return { ok: true };
  }

  if (type === "studentsCannotCamera") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    room.studentsCannotCamera = Boolean(action.enabled);
    broadcast(room);
    return { ok: true };
  }

  if (type === "mute") {
    const targetId = String(action.participantId || actor.id);
    const target = room.participants.get(targetId);
    if (!target) return { ok: false, status: 404, error: "Katılımcı bulunamadı." };
    const muted = Boolean(action.muted);
    if (target.id !== actor.id && actor.role !== "teacher") {
      return { ok: false, status: 403, error: "Başkasının sesini değiştiremezsiniz." };
    }
    if (target.role === "student" && !muted && target.id === actor.id && room.studentsCannotUnmute && !target.micRequest) {
      return { ok: false, status: 403, error: "Öğretmen öğrencilerin ses açmasını kapattı." };
    }
    if (target.id !== actor.id && actor.role === "teacher" && !muted) {
      target.micRequest = true;
      broadcast(room);
      return { ok: true };
    }
    target.muted = muted;
    if (muted) target.micRequest = false;
    if (!muted) {
      target.micRequest = false;
      room.muteAll = false;
    }
    broadcast(room);
    return { ok: true };
  }

  if (type === "camera") {
    const targetId = String(action.participantId || actor.id);
    const target = room.participants.get(targetId);
    if (!target) return { ok: false, status: 404, error: "Katılımcı bulunamadı." };
    const cameraOff = Boolean(action.cameraOff);
    if (target.id !== actor.id && actor.role !== "teacher") {
      return { ok: false, status: 403, error: "Başkasının kamerasını değiştiremezsiniz." };
    }
    if (target.role === "student" && !cameraOff && target.id === actor.id && room.studentsCannotCamera && !target.cameraRequest) {
      return { ok: false, status: 403, error: "Öğretmen öğrencilerin kamera açmasını kapattı." };
    }
    if (target.id !== actor.id && actor.role === "teacher" && !cameraOff) {
      target.cameraRequest = true;
      broadcast(room);
      return { ok: true };
    }
    target.cameraOff = cameraOff;
    target.cameraRequest = false;
    broadcast(room);
    return { ok: true };
  }

  if (type === "cameraAll") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    for (const person of room.participants.values()) {
      if (person.role === "student") {
        person.cameraOff = true;
        person.cameraRequest = false;
      }
    }
    broadcast(room);
    return { ok: true };
  }

  if (type === "requestMedia") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    const mic = Boolean(action.mic);
    const camera = Boolean(action.camera);
    const targetId = action.participantId ? String(action.participantId) : "";
    for (const person of room.participants.values()) {
      if (person.role !== "student") continue;
      if (targetId && person.id !== targetId) continue;
      if (mic) person.micRequest = true;
      if (camera) person.cameraRequest = true;
    }
    broadcast(room);
    return { ok: true };
  }

  if (type === "acceptMedia") {
    if (action.mic && actor.micRequest) {
      actor.muted = false;
      actor.micRequest = false;
      room.muteAll = false;
    }
    if (action.camera && actor.cameraRequest) {
      actor.cameraOff = false;
      actor.cameraRequest = false;
    }
    if (action.decline) {
      actor.micRequest = false;
      actor.cameraRequest = false;
    }
    broadcast(room);
    return { ok: true };
  }

  if (type === "hand") {
    if (actor.role !== "student" || !actor.admitted) {
      return { ok: false, status: 403, error: "Söz isteme öğrencilere açıktır." };
    }
    actor.handRaised = Boolean(action.raised);
    actor.handAt = actor.handRaised ? Date.now() : null;
    broadcast(room);
    return { ok: true };
  }

  if (type === "lowerHand") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    const target = room.participants.get(String(action.participantId || ""));
    if (target) {
      target.handRaised = false;
      target.handAt = null;
    }
    broadcast(room);
    return { ok: true };
  }

  if (type === "pen") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    if (action.scope === "class") {
      room.classPen = Boolean(action.enabled);
      for (const p of room.participants.values()) {
        if (p.role === "student") p.canDraw = room.classPen;
      }
    } else if (action.scope === "none") {
      room.classPen = false;
      for (const p of room.participants.values()) {
        if (p.role === "student") p.canDraw = false;
      }
    } else {
      const target = room.participants.get(String(action.participantId || ""));
      if (!target || target.role !== "student") return { ok: false, status: 404, error: "Öğrenci bulunamadı." };
      target.canDraw = Boolean(action.enabled);
      syncClassPen(room);
    }
    broadcast(room);
    return { ok: true };
  }

  if (type === "pin") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    const target = room.participants.get(String(action.participantId || ""));
    if (!target) return { ok: false, status: 404, error: "Katılımcı bulunamadı." };
    for (const p of room.participants.values()) p.pinned = p.id === room.teacherId;
    if (target.role === "student") target.pinned = Boolean(action.pinned);
    broadcast(room);
    return { ok: true };
  }

  if (type === "chatMode") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    const mode = String(action.mode || "");
    if (mode !== "closed" && mode !== "teacher" && mode !== "open") {
      return { ok: false, status: 400, error: "Geçersiz sohbet izni." };
    }
    room.chatMode = mode;
    broadcast(room);
    return { ok: true };
  }

  if (type === "chat") {
    if (!actor.admitted) return { ok: false, status: 403, error: "Bekleme odasındayken sohbet kapalıdır." };
    if (room.chatMode === "closed" && actor.role !== "teacher") {
      return { ok: false, status: 403, error: "Sohbet kapalı." };
    }
    const text = cleanChat(action.text);
    if (!text) return { ok: false, status: 400, error: "Boş ileti gönderilemez." };
    room.chat.push({
      id: newId(8),
      authorId: actor.id,
      authorName: actor.name,
      role: actor.role,
      text,
      at: Date.now(),
    });
    if (room.chat.length > 200) room.chat.splice(0, room.chat.length - 200);
    broadcast(room);
    return { ok: true };
  }

  if (type === "caption") {
    if (!actor.admitted) return { ok: false, status: 403, error: "Bekleme odasındasınız." };
    const text = cleanChat(action.text);
    if (!text) return { ok: false, status: 400, error: "Boş altyazı." };
    room.captions = room.captions.filter((item) => item.authorId !== actor.id);
    room.captions.push({
      id: newId(6),
      authorId: actor.id,
      authorName: actor.name,
      text: text.slice(0, 180),
      at: Date.now(),
    });
    if (room.captions.length > 20) room.captions.splice(0, room.captions.length - 20);
    broadcast(room);
    return { ok: true };
  }

  if (type === "react") {
    if (!actor.admitted) return { ok: false, status: 403, error: "Bekleme odasındasınız." };
    const emoji = String(action.emoji || "");
    if (!["👍", "👏", "❓", "🎉", "❤️", "😂"].includes(emoji)) return { ok: false, status: 400, error: "Geçersiz tepki." };
    room.reactions.push({ id: newId(6), emoji, authorName: actor.name, at: Date.now() });
    if (room.reactions.length > 30) room.reactions.splice(0, room.reactions.length - 30);
    broadcast(room);
    return { ok: true };
  }

  if (type === "stage") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    if (action.stageMode === "screen" || action.stageMode === "board") room.stageMode = action.stageMode;
    if (action.boardMode === "light" || action.boardMode === "dark" || action.boardMode === "grid") {
      room.boardMode = action.boardMode;
    }
    if (typeof action.boardOpen === "boolean") {
      room.boardOpen = action.boardOpen;
      room.boardRev += 1;
    }
    if (typeof action.screenSharing === "boolean") {
      room.screenSharing = action.screenSharing;
      if (action.screenSharing) room.stageMode = "screen";
      else if (room.stageMode === "screen") room.stageMode = "board";
    }
    syncAutoView(room);
    broadcast(room);
    return { ok: true };
  }

  if (type === "view") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    const mode = String(action.mode || "");
    if (mode !== "speaker" && mode !== "gallery" && mode !== "content" && mode !== "side") {
      return { ok: false, status: 400, error: "Geçersiz görünüm." };
    }
    room.viewMode = mode;
    if (typeof action.force === "boolean") room.viewForced = action.force;
    broadcast(room);
    return { ok: true };
  }

  if (type === "layout") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    const layout = String(action.layout || "");
    if (layout !== "content" && layout !== "shoulder" && layout !== "background" && layout !== "side") {
      return { ok: false, status: 400, error: "Geçersiz sunum düzeni." };
    }
    room.presenterLayout = layout;
    broadcast(room);
    return { ok: true };
  }

  if (type === "page") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    const dir = String(action.dir || "");
    if (dir === "add") {
      if (room.boardPages.length >= 20) return { ok: false, status: 400, error: "En fazla 20 sayfa." };
      room.boardPages.push([]);
      room.boardPage = room.boardPages.length - 1;
      room.redo = [];
    } else if (dir === "next") {
      room.boardPage = Math.min(room.boardPages.length - 1, room.boardPage + 1);
      room.redo = [];
    } else if (dir === "prev") {
      room.boardPage = Math.max(0, room.boardPage - 1);
      room.redo = [];
    } else {
      return { ok: false, status: 400, error: "Geçersiz sayfa işlemi." };
    }
    currentStrokes(room);
    broadcast(room);
    return { ok: true };
  }

  if (type === "stroke") {
    if (!canDraw(room, actor)) return { ok: false, status: 403, error: "Kalem izniniz yok." };
    const stroke = action.stroke as Stroke | undefined;
    if (!stroke || !Array.isArray(stroke.points) || stroke.points.length === 0 || stroke.points.length > 2500) {
      return { ok: false, status: 400, error: "Geçersiz çizim." };
    }
    const clean: Stroke = {
      id: String(stroke.id || newId(8)).slice(0, 40),
      authorId: actor.id,
      authorName: actor.name,
      tool: stroke.tool,
      color: String(stroke.color || "#f8fafc").slice(0, 20),
      width: Math.min(28, Math.max(1, Number(stroke.width) || 3)),
      points: stroke.points.map((p) => ({ x: clamp01(p.x), y: clamp01(p.y) })),
      text: stroke.text ? String(stroke.text).slice(0, 180) : undefined,
      stamp: stroke.stamp,
      at: Date.now(),
    };
    const allowed = ["pen", "highlighter", "line", "arrow", "rect", "ellipse", "stamp", "text", "ruler"];
    if (!allowed.includes(clean.tool)) return { ok: false, status: 400, error: "Geçersiz araç." };
    const strokes = currentStrokes(room);
    strokes.push(clean);
    room.redo = room.redo.filter((item) => item.authorId !== actor.id);
    if (strokes.length > 1500) strokes.splice(0, strokes.length - 1500);
    room.cursors = room.cursors.filter((c) => c.authorId !== actor.id);
    broadcast(room);
    return { ok: true };
  }

  if (type === "erase") {
    if (!canDraw(room, actor)) return { ok: false, status: 403, error: "Kalem izniniz yok." };
    const x = clamp01(action.x);
    const y = clamp01(action.y);
    const strokes = currentStrokes(room);
    const removed: Stroke[] = [];
    room.boardPages[room.boardPage] = strokes.filter((stroke) => {
      const allowed = actor.role === "teacher" || stroke.authorId === actor.id;
      if (!allowed || !hitsStroke(stroke, x, y)) return true;
      removed.push(stroke);
      return false;
    });
    if (removed.length) {
      room.eraseUndo.push({ actorId: actor.id, page: room.boardPage, at: Date.now(), strokes: removed });
      if (room.eraseUndo.length > 40) room.eraseUndo.splice(0, room.eraseUndo.length - 40);
    }
    currentStrokes(room);
    broadcast(room);
    return { ok: true };
  }

  if (type === "undo" || type === "redo") {
    if (!canDraw(room, actor)) return { ok: false, status: 403, error: "Kalem izniniz yok." };
    const strokes = currentStrokes(room);
    if (type === "undo") {
      let strokeAt = 0;
      let strokeIndex = -1;
      for (let i = strokes.length - 1; i >= 0; i -= 1) {
        if (strokes[i].authorId === actor.id) {
          strokeIndex = i;
          strokeAt = strokes[i].at || 0;
          break;
        }
      }
      let eraseIndex = -1;
      for (let i = room.eraseUndo.length - 1; i >= 0; i -= 1) {
        if (room.eraseUndo[i].actorId === actor.id && room.eraseUndo[i].page === room.boardPage) {
          eraseIndex = i;
          break;
        }
      }
      const eraseAt = eraseIndex >= 0 ? room.eraseUndo[eraseIndex].at : 0;
      if (eraseIndex >= 0 && eraseAt >= strokeAt) {
        const [entry] = room.eraseUndo.splice(eraseIndex, 1);
        for (const stroke of entry.strokes) {
          if (!strokes.some((item) => item.id === stroke.id)) strokes.push(stroke);
        }
      } else if (strokeIndex >= 0) {
        const [removed] = strokes.splice(strokeIndex, 1);
        room.redo.push(removed);
      }
    } else {
      for (let i = room.redo.length - 1; i >= 0; i -= 1) {
        if (room.redo[i].authorId === actor.id) {
          const [restored] = room.redo.splice(i, 1);
          strokes.push(restored);
          break;
        }
      }
    }
    broadcast(room);
    return { ok: true };
  }

  if (type === "clear") {
    const scope = String(action.scope || "");
    if (actor.role !== "teacher") {
      if (!canDraw(room, actor) || scope !== "mine") return { ok: false, status: 403, error: "Yalnızca kendi çizimlerinizi silebilirsiniz." };
    }
    if (scope === "mine") mapAllStrokes(room, (s) => s.authorId !== actor.id);
    else if (scope === "students") mapAllStrokes(room, (s) => s.authorId === actor.id);
    else if (scope === "text") mapAllStrokes(room, (s) => s.tool !== "text");
    else if (scope === "all") {
      room.boardPages = room.boardPages.map(() => []);
      currentStrokes(room);
    } else return { ok: false, status: 400, error: "Geçersiz silme seçeneği." };
    room.redo = [];
    room.eraseUndo = [];
    broadcast(room);
    return { ok: true };
  }

  if (type === "laser" || type === "cursor") {
    if (!canDraw(room, actor) && type === "laser") {
      return { ok: false, status: 403, error: "Kalem izniniz yok." };
    }
    if (!actor.admitted) return { ok: false, status: 403, error: "Bekleme odasındasınız." };
    const point = {
      authorId: actor.id,
      authorName: actor.name,
      x: clamp01(action.x),
      y: clamp01(action.y),
      at: Date.now(),
    };
    if (type === "laser") {
      room.lasers = room.lasers.filter((l) => l.authorId !== actor.id);
      room.lasers.push(point);
    } else {
      room.cursors = room.cursors.filter((c) => c.authorId !== actor.id);
      room.cursors.push(point);
    }
    broadcast(room);
    return { ok: true };
  }

  if (type === "speaking") {
    actor.speaking = Boolean(action.speaking) && !actor.muted;
    broadcast(room);
    return { ok: true };
  }

  if (type === "tracks") {
    const sessionId = String(action.sessionId || "");
    if (!sessionId || sessionId.length > 80) return { ok: false, status: 400, error: "Geçersiz oturum." };
    if (sessionOwner(room, sessionId) && sessionOwner(room, sessionId) !== actor.id) {
      return { ok: false, status: 403, error: "Bu SFU oturumu size ait değil." };
    }
    actor.publishSessionId = sessionId;
    rememberSession(room, actor.id, sessionId);
    const tracks = (action.tracks || {}) as Participant["tracks"];
    actor.tracks = {
      camera: tracks.camera ? String(tracks.camera).slice(0, 40) : undefined,
      mic: tracks.mic ? String(tracks.mic).slice(0, 40) : undefined,
      screen: tracks.screen ? String(tracks.screen).slice(0, 40) : undefined,
      screenAudio: tracks.screenAudio ? String(tracks.screenAudio).slice(0, 40) : undefined,
    };
    broadcast(room);
    return { ok: true };
  }

  if (type === "lessonTitle") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    const title = String(action.title || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60);
    room.lessonTitle = title || "Canlı ders";
    broadcast(room);
    return { ok: true };
  }

  if (type === "freeze") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    if (action.clear) room.frozenFrame = null;
    else {
      const frame = cleanFrame(action.frame);
      if (!frame) return { ok: false, status: 400, error: "Kare dondurulamadı." };
      room.frozenFrame = frame;
      room.boardOpen = true;
      room.boardRev += 1;
    }
    syncAutoView(room);
    broadcast(room);
    return { ok: true };
  }

  if (type === "focus") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    const now = Date.now();
    if (action.running) {
      const remain = room.focusRunning && room.focusEndsAt ? Math.max(0, room.focusEndsAt - now) : room.focusRemainingMs;
      room.focusRunning = true;
      room.focusEndsAt = now + (remain || 25 * 60 * 1000);
    } else {
      if (room.focusRunning && room.focusEndsAt) room.focusRemainingMs = Math.max(0, room.focusEndsAt - now);
      room.focusRunning = false;
      room.focusEndsAt = null;
    }
    if (action.reset) {
      room.focusRunning = false;
      room.focusEndsAt = null;
      room.focusRemainingMs = 25 * 60 * 1000;
    }
    broadcast(room);
    return { ok: true };
  }

  if (type === "testAuth") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    const target = room.participants.get(String(action.participantId || ""));
    if (!target || target.role !== "student") return { ok: false, status: 404, error: "Öğrenci bulunamadı." };
    target.canQuiz = Boolean(action.enabled);
    broadcast(room);
    return { ok: true };
  }

  if (type === "quizStart") {
    const denied = requireQuizHost(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    const count = Math.min(40, Math.max(1, Number(action.count) || 5));
    const timer = normalizeTimer(action.timer);
    const kind = normalizeKind(action.kind);
    const kept = emptyQuiz();
    kept.archive = [...room.quiz.archive, ...room.quiz.questions];
    kept.podiumOn = room.quiz.podiumOn;
    kept.podiumMode = room.quiz.podiumMode;
    kept.podiumEvery = room.quiz.podiumEvery;
    kept.timesPublished = room.quiz.timesPublished;
    kept.presentation = action.presentation === "full" ? "full" : "mini";
    room.quiz = {
      ...kept,
      active: true,
      finished: false,
      speedBonus: action.speedBonus !== false,
      plannedCount: count,
      questions: [newQuestion(kept.archive.length, timer, kind, action)],
      currentIndex: 0,
      showingBoard: false,
    };
    scheduleDemoAnswers(room);
    broadcast(room);
    return { ok: true };
  }

  if (type === "quizSettings") {
    const denied = requireQuizHost(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    if (typeof action.podiumOn === "boolean") room.quiz.podiumOn = action.podiumOn;
    if (action.podiumMode === "each" || action.podiumMode === "every" || action.podiumMode === "end") {
      room.quiz.podiumMode = action.podiumMode as PodiumMode;
    }
    if (action.podiumEvery != null) room.quiz.podiumEvery = Math.min(20, Math.max(1, Number(action.podiumEvery) || 2));
    if (action.presentation === "mini" || action.presentation === "full") room.quiz.presentation = action.presentation;
    const question = currentQuestion(room);
    if (question && typeof action.prompt === "string") question.prompt = action.prompt.replace(/\s+/g, " ").trim().slice(0, 240);
    if (question && action.options && typeof action.options === "object") {
      const next: QuizQuestion["options"] = {};
      for (const choice of CHOICES) {
        const value = (action.options as Record<string, unknown>)[choice];
        if (typeof value === "string" && value.trim()) next[choice] = value.trim().slice(0, 80);
      }
      question.options = next;
    }
    if (question && action.snapshot) question.snapshot = cleanFrame(action.snapshot);
    broadcast(room);
    return { ok: true };
  }

  if (type === "quizReset") {
    const denied = requireQuizHost(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    if (!action.confirm) return { ok: false, status: 400, error: "Sıfırlamak için onay gerekli." };
    const settings = room.quiz;
    room.quiz = emptyQuiz();
    room.quiz.podiumOn = settings.podiumOn;
    room.quiz.podiumMode = settings.podiumMode;
    room.quiz.podiumEvery = settings.podiumEvery;
    broadcast(room);
    return { ok: true };
  }

  if (type === "quizPublishTimes") {
    const denied = requireQuizHost(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    room.quiz.timesPublished = Boolean(action.enabled);
    broadcast(room);
    return { ok: true };
  }

  if (type === "quizLock") {
    const denied = requireQuizHost(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    const question = currentQuestion(room);
    if (!question) return { ok: false, status: 400, error: "Açık soru yok." };
    question.locked = true;
    broadcast(room);
    return { ok: true };
  }

  if (type === "quizAnswer") {
    if (actor.role !== "student" || !actor.admitted) {
      return { ok: false, status: 403, error: "Yalnızca dersteki öğrenciler yanıtlayabilir." };
    }
    const question = currentQuestion(room);
    if (!room.quiz.active || !question || question.locked) {
      return { ok: false, status: 409, error: "Yanıtlar kilitli." };
    }
    if (question.timer > 0 && Date.now() > question.startedAt + question.timer * 1000 + 1500) {
      question.locked = true;
      broadcast(room);
      return { ok: false, status: 409, error: "Süre doldu." };
    }
    if (question.answers[actor.id]) return { ok: false, status: 409, error: "Yanıtınız zaten alındı." };
    if (question.kind === "blank") {
      const text = String(action.text || "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80);
      if (!text) return { ok: false, status: 400, error: "Kısa bir yanıt yazın." };
      question.answers[actor.id] = { text, at: Date.now() };
    } else {
      const choice = String(action.choice || "") as Choice;
      const allowed = question.kind === "abcde" ? CHOICES : CHOICES.slice(0, 4);
      if (!allowed.includes(choice)) return { ok: false, status: 400, error: "Geçersiz şık." };
      question.answers[actor.id] = { choice, at: Date.now() };
    }
    broadcast(room);
    return { ok: true };
  }

  if (type === "quizCorrect") {
    const denied = requireQuizHost(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    const question = currentQuestion(room);
    if (!question) return { ok: false, status: 400, error: "Açık soru yok." };
    if (question.kind === "blank") return { ok: false, status: 400, error: "Boşluk sorusunda şık işaretlenmez." };
    const choice = String(action.choice || "") as Choice;
    const allowed = question.kind === "abcde" ? CHOICES : CHOICES.slice(0, 4);
    if (!allowed.includes(choice)) return { ok: false, status: 400, error: "Geçersiz şık." };
    question.locked = true;
    question.correct = choice;
    question.graded = true;
    room.quiz.showingBoard = true;
    broadcast(room);
    return { ok: true };
  }

  if (type === "quizMark") {
    const denied = requireQuizHost(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    const question = currentQuestion(room);
    if (!question || question.kind !== "blank") return { ok: false, status: 400, error: "İşaretlenecek boşluk sorusu yok." };
    const answer = question.answers[String(action.participantId || "")];
    if (!answer) return { ok: false, status: 404, error: "Yanıt bulunamadı." };
    answer.accepted = Boolean(action.accepted);
    broadcast(room);
    return { ok: true };
  }

  if (type === "quizReveal") {
    const denied = requireQuizHost(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    const question = currentQuestion(room);
    if (!question) return { ok: false, status: 400, error: "Açık soru yok." };
    question.locked = true;
    question.graded = true;
    room.quiz.showingBoard = true;
    broadcast(room);
    return { ok: true };
  }

  if (type === "quizNext") {
    const denied = requireQuizHost(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    if (!room.quiz.active) return { ok: false, status: 400, error: "Test açık değil." };
    if (room.quiz.questions.length >= room.quiz.plannedCount) {
      room.quiz.active = false;
      room.quiz.finished = true;
      room.quiz.showingBoard = true;
      broadcast(room);
      return { ok: true };
    }
    const timer = normalizeTimer(action.timer ?? currentQuestion(room)?.timer ?? 0);
    const kind = normalizeKind(action.kind ?? currentQuestion(room)?.kind ?? "abcd");
    const nextIndex = room.quiz.archive.length + room.quiz.questions.length;
    room.quiz.questions.push(newQuestion(nextIndex, timer, kind, action));
    room.quiz.currentIndex = room.quiz.questions.length - 1;
    room.quiz.showingBoard = false;
    scheduleDemoAnswers(room);
    broadcast(room);
    return { ok: true };
  }

  if (type === "quizFinish") {
    const denied = requireQuizHost(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    room.quiz.active = false;
    room.quiz.finished = true;
    room.quiz.showingBoard = true;
    broadcast(room);
    return { ok: true };
  }

  if (type === "quizDismiss") {
    const denied = requireQuizHost(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    room.quiz.showingBoard = false;
    room.quiz.active = false;
    broadcast(room);
    return { ok: true };
  }

  if (type === "quizBonus") {
    const denied = requireQuizHost(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    room.quiz.speedBonus = Boolean(action.enabled);
    broadcast(room);
    return { ok: true };
  }

  return { ok: false, status: 400, error: "Bilinmeyen işlem." };
}

function normalizeTimer(value: unknown): TimerOption {
  const n = Number(value);
  if (n === 30 || n === 60) return n;
  return 0;
}

function normalizeKind(value: unknown): QuestionKind {
  if (value === "abcde" || value === "blank") return value;
  return "abcd";
}

function newQuestion(index: number, timer: TimerOption, kind: QuestionKind = "abcd", action: Record<string, unknown> = {}): QuizQuestion {
  const prompt = typeof action.prompt === "string" ? action.prompt.replace(/\s+/g, " ").trim().slice(0, 240) : "";
  return {
    id: newId(8),
    index,
    kind,
    timer,
    startedAt: Date.now(),
    locked: false,
    graded: false,
    correct: null,
    answers: {},
    prompt,
    options: {},
    snapshot: cleanFrame(action.snapshot),
  };
}

function questionPoints(question: QuizQuestion, studentId: string, streakBefore: number): { points: number; hit: boolean; answered: boolean; streak: number } {
  const answer = question.answers[studentId];
  if (!answer) return { points: 0, hit: false, answered: false, streak: 0 };
  const hit = question.kind === "blank" ? Boolean(answer.accepted) : answer.choice === question.correct;
  if (!hit) return { points: 0, hit: false, answered: true, streak: 0 };
  const elapsed = Math.max(0, answer.at - question.startedAt);
  let points = 1000;
  if (question.timer > 0) {
    const ratio = Math.min(1, elapsed / (question.timer * 1000));
    points = Math.round(1000 - ratio * 500);
  }
  const streak = streakBefore + 1;
  if (streak > 1) points += Math.min(500, (streak - 1) * 100);
  return { points, hit: true, answered: true, streak };
}

export function scoreboard(room: Room): ScoreRow[] {
  const students = [...room.participants.values()].filter((p) => p.role === "student" && p.admitted);
  const graded = [...room.quiz.archive, ...room.quiz.questions].filter((question) =>
    question.kind === "blank" ? question.graded : Boolean(question.correct),
  );
  const previous = graded.slice(0, -1);
  const rankBefore = new Map<string, number>();
  previousScoreboard(students, previous).forEach((row, index) => rankBefore.set(row.id, index + 1));

  const rows = students.map((student) => {
    let correct = 0;
    let wrong = 0;
    let blank = 0;
    let score = 0;
    let streak = 0;
    let delta = 0;
    graded.forEach((question, index) => {
      const result = questionPoints(question, student.id, streak);
      streak = result.streak;
      if (!result.answered) blank += 1;
      else if (result.hit) correct += 1;
      else wrong += 1;
      score += result.points;
      if (index === graded.length - 1) delta = result.points;
    });
    return { id: student.id, name: student.name, correct, wrong, blank, score, delta, rank: 0, rankGain: 0 };
  });
  rows.sort((a, b) => b.score - a.score || b.correct - a.correct || a.name.localeCompare(b.name, "tr"));
  rows.forEach((row, index) => {
    row.rank = index + 1;
    const before = rankBefore.get(row.id) || rows.length;
    row.rankGain = Math.max(0, before - row.rank);
  });
  return rows;
}

function previousScoreboard(students: Participant[], questions: QuizQuestion[]): { id: string; score: number }[] {
  return students
    .map((student) => {
      let score = 0;
      let streak = 0;
      for (const question of questions) {
        const result = questionPoints(question, student.id, streak);
        streak = result.streak;
        score += result.points;
      }
      return { id: student.id, score };
    })
    .sort((a, b) => b.score - a.score);
}

export function teacherToken(room: Room): string {
  return room.teacherToken;
}

export function setPublishSession(roomId: string, participantId: string, sessionId: string): boolean {
  const room = getRoom(roomId);
  const actor = room?.participants.get(participantId);
  if (!room || !actor) return false;
  actor.publishSessionId = sessionId;
  rememberSession(room, participantId, sessionId);
  broadcast(room);
  return true;
}

export type StoredRoom = Omit<
  Room,
  "participants" | "banned" | "removed" | "identities" | "listeners" | "demoTimers" | "sessionCreates" | "strokes"
> & {
  participants: [string, Participant][];
  banned: string[];
  removed?: string[];
  identities?: [string, string][];
  sessionCreates: [string, number][];
  strokes?: Stroke[];
};

function hydrate(row: StoredRoom): Room {
  const pages = row.boardPages?.length ? row.boardPages : [row.strokes || []];
  const page = Math.min(Math.max(0, row.boardPage || 0), pages.length - 1);
  const quiz = row.quiz || emptyQuiz();
  if (typeof quiz.showingBoard !== "boolean") quiz.showingBoard = false;
  if (!Array.isArray(quiz.archive)) quiz.archive = [];
  if (quiz.presentation !== "full") quiz.presentation = "mini";
  if (typeof quiz.podiumOn !== "boolean") quiz.podiumOn = true;
  if (quiz.podiumMode !== "every" && quiz.podiumMode !== "end") quiz.podiumMode = "each";
  if (!quiz.podiumEvery) quiz.podiumEvery = 2;
  if (typeof quiz.timesPublished !== "boolean") quiz.timesPublished = false;
  for (const question of [...quiz.questions, ...quiz.archive]) {
    if (!question.kind) question.kind = "abcd";
    if (typeof question.graded !== "boolean") question.graded = Boolean(question.correct);
    if (typeof question.prompt !== "string") question.prompt = "";
    if (!question.options) question.options = {};
    if (typeof question.snapshot !== "string") question.snapshot = null;
  }
  return {
    id: row.id,
    alias: row.alias || newAlias(),
    lessonTitle: row.lessonTitle || "Canlı ders",
    frozenFrame: row.frozenFrame || null,
    focusRunning: Boolean(row.focusRunning),
    focusEndsAt: row.focusEndsAt || null,
    focusRemainingMs: row.focusRemainingMs || 25 * 60 * 1000,
    demo: row.demo,
    ended: Boolean(row.ended),
    pinHash: row.pinHash,
    locked: row.locked,
    live: typeof row.live === "boolean" ? row.live : true,
    waitingRoom: row.waitingRoom,
    chatMode: row.chatMode,
    muteAll: row.muteAll,
    studentsCannotUnmute: row.studentsCannotUnmute,
    studentsCannotCamera: Boolean(row.studentsCannotCamera),
    inviteCode: row.inviteCode || newInviteCode(),
    classPen: row.classPen,
    stageMode: row.stageMode,
    boardMode: row.boardMode,
    boardOpen: Boolean(row.boardOpen),
    boardRev: row.boardRev || 0,
    boardPages: pages,
    boardPage: page,
    redo: row.redo || [],
    eraseUndo: row.eraseUndo || [],
    screenSharing: row.screenSharing,
    viewMode: row.viewMode || "gallery",
    viewForced: Boolean(row.viewForced),
    presenterLayout: row.presenterLayout || "content",
    startedAt: row.startedAt,
    teacherId: row.teacherId,
    teacherToken: row.teacherToken,
    coachId: row.coachId || null,
    participants: new Map(row.participants),
    banned: new Set(row.banned),
    removed: new Set(row.removed || []),
    identities: new Map(row.identities || []),
    teacherGoneAt: row.teacherGoneAt || null,
    strokes: pages[page],
    chat: row.chat || [],
    quiz,
    reactions: row.reactions || [],
    lasers: row.lasers || [],
    cursors: row.cursors || [],
    captions: row.captions || [],
    listeners: new Map(),
    demoTimers: [],
    lastActiveAt: row.lastActiveAt,
    sessionCreates: new Map(row.sessionCreates || []),
    ownedSessions: row.ownedSessions || [],
  };
}

export function exportRooms(): StoredRoom[] {
  sweepRooms();
  return [...rooms().values()].map((room) => ({
    id: room.id,
    alias: room.alias,
    lessonTitle: room.lessonTitle,
    frozenFrame: room.frozenFrame,
    focusRunning: room.focusRunning,
    focusEndsAt: room.focusEndsAt,
    focusRemainingMs: room.focusRemainingMs,
    demo: room.demo,
    ended: room.ended,
    pinHash: room.pinHash,
    locked: room.locked,
    live: room.live,
    waitingRoom: room.waitingRoom,
    chatMode: room.chatMode,
    muteAll: room.muteAll,
    studentsCannotUnmute: room.studentsCannotUnmute,
    studentsCannotCamera: room.studentsCannotCamera,
    inviteCode: room.inviteCode,
    classPen: room.classPen,
    stageMode: room.stageMode,
    boardMode: room.boardMode,
    boardOpen: room.boardOpen,
    boardRev: room.boardRev,
    boardPages: room.boardPages,
    boardPage: room.boardPage,
    redo: room.redo,
    eraseUndo: room.eraseUndo,
    screenSharing: room.screenSharing,
    viewMode: room.viewMode,
    viewForced: room.viewForced,
    presenterLayout: room.presenterLayout,
    startedAt: room.startedAt,
    teacherId: room.teacherId,
    teacherToken: room.teacherToken,
    coachId: room.coachId,
    participants: [...room.participants.entries()],
    banned: [...room.banned],
    removed: [...room.removed],
    identities: [...room.identities.entries()],
    teacherGoneAt: room.teacherGoneAt,
    chat: room.chat,
    quiz: room.quiz,
    reactions: room.reactions,
    lasers: room.lasers,
    cursors: room.cursors,
    captions: room.captions,
    lastActiveAt: room.lastActiveAt,
    sessionCreates: [...room.sessionCreates.entries()],
    ownedSessions: room.ownedSessions,
  }));
}

export function importRooms(rows: StoredRoom[]) {
  for (const room of rooms().values()) {
    for (const timer of room.demoTimers) clearTimeout(timer);
  }
  rooms().clear();
  coachIndex().clear();
  inviteIndex().clear();
  for (const row of rows) {
    const room = hydrate(row);
    if (room.ended && Date.now() - room.lastActiveAt > ENDED_KEEP_MS) continue;
    rooms().set(room.id, room);
    for (const person of room.participants.values()) {
      if (typeof person.canQuiz !== "boolean") person.canQuiz = false;
    }
    if (room.coachId) coachIndex().set(room.coachId, room.id);
    bindInvite(room);
    for (const person of room.participants.values()) {
      if (typeof person.micRequest !== "boolean") person.micRequest = false;
      if (typeof person.cameraRequest !== "boolean") person.cameraRequest = false;
    }
  }
}
