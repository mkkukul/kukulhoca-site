import { hashPin, newId, realtimeConfigured } from "./auth";
import { clamp01, cleanChat, cleanName } from "./sanitize";
import {
  CHOICES,
  MAX_STUDENTS,
  type ChatMode,
  type Choice,
  type Participant,
  type QuizQuestion,
  type Role,
  type RoomPublic,
  type Stroke,
  type TimerOption,
} from "./types";

type Listener = (payload: string) => void;

export type Room = {
  id: string;
  demo: boolean;
  pinHash: string | null;
  locked: boolean;
  waitingRoom: boolean;
  chatMode: ChatMode;
  muteAll: boolean;
  studentsCannotUnmute: boolean;
  classPen: boolean;
  stageMode: "screen" | "board";
  boardMode: "light" | "dark" | "grid";
  screenSharing: boolean;
  startedAt: number;
  teacherId: string;
  teacherToken: string;
  participants: Map<string, Participant>;
  banned: Set<string>;
  strokes: Stroke[];
  redo: Stroke[];
  chat: RoomPublic["chat"];
  quiz: RoomPublic["quiz"];
  reactions: RoomPublic["reactions"];
  lasers: RoomPublic["lasers"];
  cursors: RoomPublic["cursors"];
  listeners: Map<string, Set<Listener>>;
  demoTimers: ReturnType<typeof setTimeout>[];
  lastActiveAt: number;
  sessionCreates: Map<string, number>;
};

const MAX_ROOMS = 80;
const ROOM_IDLE_MS = 6 * 60 * 60 * 1000;
const ROOM_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const MAX_SESSION_CREATES = 8;

const DEMO_NAMES = ["Ayşe", "Mehmet", "Zeynep", "Can", "Elif", "Burak", "Deniz", "Selin", "Emre", "İrem"];

function rooms(): Map<string, Room> {
  const g = globalThis as typeof globalThis & { __61lgeRooms?: Map<string, Room> };
  if (!g.__61lgeRooms) g.__61lgeRooms = new Map();
  return g.__61lgeRooms;
}

function emptyQuiz(): RoomPublic["quiz"] {
  return {
    active: false,
    finished: false,
    speedBonus: false,
    plannedCount: 5,
    questions: [],
    currentIndex: 0,
  };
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
    pinned: role === "teacher",
    speaking: false,
    simulated,
    joinedAt: Date.now(),
    publishSessionId: null,
    tracks: {},
  };
}

function dropRoom(room: Room) {
  for (const timer of room.demoTimers) clearTimeout(timer);
  rooms().delete(room.id);
}

export function sweepRooms() {
  const now = Date.now();
  for (const room of rooms().values()) {
    const idle = now - room.lastActiveAt > ROOM_IDLE_MS;
    const expired = now - room.startedAt > ROOM_MAX_AGE_MS;
    if (idle || expired) dropRoom(room);
  }
}

export function getRoom(roomId: string): Room | undefined {
  sweepRooms();
  const room = rooms().get(roomId);
  if (room) room.lastActiveAt = Date.now();
  return room;
}

export function createRoom(teacherName: string, pin: string): { room: Room; teacher: Participant } | null {
  sweepRooms();
  if (rooms().size >= MAX_ROOMS) return null;
  const id = newId(16);
  const teacher = makeParticipant(newId(12), cleanName(teacherName), "teacher");
  teacher.admitted = true;
  teacher.muted = false;
  const room: Room = {
    id,
    demo: !realtimeConfigured(),
    pinHash: pin ? hashPin(id, pin) : null,
    locked: false,
    waitingRoom: true,
    chatMode: "open",
    muteAll: false,
    studentsCannotUnmute: false,
    classPen: false,
    stageMode: "board",
    boardMode: "light",
    screenSharing: false,
    startedAt: Date.now(),
    teacherId: teacher.id,
    teacherToken: newId(24),
    participants: new Map([[teacher.id, teacher]]),
    banned: new Set(),
    strokes: [],
    redo: [],
    chat: [],
    quiz: emptyQuiz(),
    reactions: [],
    lasers: [],
    cursors: [],
    listeners: new Map(),
    demoTimers: [],
    lastActiveAt: Date.now(),
    sessionCreates: new Map(),
  };
  rooms().set(id, room);
  if (room.demo) scheduleDemoWaiting(room);
  return { room, teacher };
}

function studentCount(room: Room): number {
  let n = 0;
  for (const p of room.participants.values()) if (p.role === "student") n += 1;
  return n;
}

function scheduleDemoWaiting(room: Room) {
  const timer = setTimeout(() => {
    if (!rooms().has(room.id)) return;
    for (let i = 0; i < 4; i += 1) {
      if (studentCount(room) >= MAX_STUDENTS) break;
      const student = makeParticipant(`demo-${i + 1}`, DEMO_NAMES[i], "student", true);
      student.admitted = false;
      room.participants.set(student.id, student);
    }
    broadcast(room);
  }, 1200);
  room.demoTimers.push(timer);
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
      const choice = CHOICES[(index + live.index) % CHOICES.length];
      live.answers[student.id] = { choice, at: Date.now() };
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
  if (!isTeacher) {
    for (const question of quiz.questions) {
      const mine = viewerId ? question.answers[viewerId] : undefined;
      question.answers = mine && viewerId ? { [viewerId]: mine } : {};
      if (!question.correct) question.correct = null;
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
  const showBoard = Boolean(viewer?.admitted || isTeacher);
  let distribution: RoomPublic["distribution"] = null;
  if (question && (isTeacher ? question.locked || question.correct : Boolean(question.correct))) {
    distribution = { A: 0, B: 0, C: 0, D: 0 };
    for (const answer of Object.values(question.answers)) distribution[answer.choice] += 1;
  }

  return {
    id: room.id,
    demo: room.demo,
    locked: room.locked,
    waitingRoom: room.waitingRoom,
    hasPin: Boolean(room.pinHash),
    chatMode: room.chatMode,
    muteAll: room.muteAll,
    studentsCannotUnmute: room.studentsCannotUnmute,
    classPen: room.classPen,
    stageMode: room.stageMode,
    boardMode: room.boardMode,
    screenSharing: room.screenSharing,
    startedAt: room.startedAt,
    teacherId: room.teacherId,
    participants,
    waiting,
    strokes: room.strokes,
    chat,
    quiz,
    reactions: room.reactions.filter((r) => Date.now() - r.at < 8000),
    lasers: room.lasers.filter((l) => Date.now() - l.at < 1500),
    cursors: room.cursors.filter((c) => Date.now() - c.at < 2500),
    you: viewer
      ? { id: viewer.id, role: viewer.role, admitted: viewer.admitted, name: viewer.name }
      : null,
    scores: showBoard ? scoreboard(room) : [],
    distribution,
    markedCount: question ? Object.keys(question.answers).length : 0,
  };
}

export function takeSessionSlot(room: Room, participantId: string): boolean {
  const used = room.sessionCreates.get(participantId) || 0;
  if (used >= MAX_SESSION_CREATES) return false;
  room.sessionCreates.set(participantId, used + 1);
  room.lastActiveAt = Date.now();
  return true;
}

export function broadcast(room: Room) {
  room.lastActiveAt = Date.now();
  for (const [pid, set] of room.listeners) {
    const payload = `data: ${JSON.stringify(publicRoom(room, pid))}\n\n`;
    for (const listener of set) listener(payload);
  }
}

export function subscribe(room: Room, participantId: string, listener: Listener): () => void {
  let set = room.listeners.get(participantId);
  if (!set) {
    set = new Set();
    room.listeners.set(participantId, set);
  }
  set.add(listener);
  listener(`data: ${JSON.stringify(publicRoom(room, participantId))}\n\n`);
  return () => {
    set?.delete(listener);
    if (set && set.size === 0) room.listeners.delete(participantId);
  };
}

export function joinStudent(
  room: Room,
  participantId: string,
  name: string,
  pin: string,
): { ok: true; participant: Participant } | { ok: false; status: number; error: string } {
  if (room.banned.has(participantId)) {
    return { ok: false, status: 403, error: "Bu odaya girişiniz engellendi." };
  }
  if (room.locked) {
    return { ok: false, status: 403, error: "Oda kilitli. Yeni katılımcı alınmıyor." };
  }
  if (room.pinHash && hashPin(room.id, pin) !== room.pinHash) {
    return { ok: false, status: 403, error: "Oda şifresi hatalı." };
  }
  const existing = room.participants.get(participantId);
  if (existing) return { ok: true, participant: existing };
  if (studentCount(room) >= MAX_STUDENTS) {
    return { ok: false, status: 409, error: "Oda dolu. En fazla 10 öğrenci katılabilir." };
  }
  const participant = makeParticipant(participantId, cleanName(name), "student");
  participant.admitted = !room.waitingRoom;
  participant.canDraw = room.classPen;
  if (room.muteAll) participant.muted = true;
  room.participants.set(participant.id, participant);
  broadcast(room);
  return { ok: true, participant };
}

function requireTeacher(room: Room, actor: Participant): string | null {
  if (actor.role !== "teacher" || actor.id !== room.teacherId) return "Bu işlem yalnızca öğretmene açıktır.";
  return null;
}

function canDraw(room: Room, actor: Participant): boolean {
  if (actor.role === "teacher") return true;
  return actor.admitted && (actor.canDraw || room.classPen);
}

export function applyAction(
  room: Room,
  actor: Participant,
  action: Record<string, unknown>,
): { ok: true } | { ok: false; status: number; error: string } {
  const type = String(action.type || "");

  if (type === "admit" || type === "admitAll" || type === "reject") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    if (type === "admitAll") {
      for (const p of room.participants.values()) {
        if (p.role === "student" && !p.admitted) p.admitted = true;
      }
    } else {
      const target = room.participants.get(String(action.participantId || ""));
      if (!target || target.role !== "student") return { ok: false, status: 404, error: "Öğrenci bulunamadı." };
      if (type === "admit") target.admitted = true;
      else room.participants.delete(target.id);
    }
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
    room.participants.delete(target.id);
    if (action.ban) room.banned.add(target.id);
    broadcast(room);
    return { ok: true };
  }

  if (type === "muteAll") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    room.muteAll = true;
    for (const p of room.participants.values()) if (p.role === "student") p.muted = true;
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

  if (type === "mute") {
    const targetId = String(action.participantId || actor.id);
    const target = room.participants.get(targetId);
    if (!target) return { ok: false, status: 404, error: "Katılımcı bulunamadı." };
    const muted = Boolean(action.muted);
    if (target.id !== actor.id && actor.role !== "teacher") {
      return { ok: false, status: 403, error: "Başkasının sesini değiştiremezsiniz." };
    }
    if (target.role === "student" && !muted && target.id === actor.id && room.studentsCannotUnmute) {
      return { ok: false, status: 403, error: "Öğretmen öğrencilerin ses açmasını kapattı." };
    }
    target.muted = muted;
    if (!muted) room.muteAll = false;
    broadcast(room);
    return { ok: true };
  }

  if (type === "camera") {
    actor.cameraOff = Boolean(action.cameraOff);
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
    } else {
      const target = room.participants.get(String(action.participantId || ""));
      if (!target || target.role !== "student") return { ok: false, status: 404, error: "Öğrenci bulunamadı." };
      target.canDraw = Boolean(action.enabled);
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

  if (type === "react") {
    if (!actor.admitted) return { ok: false, status: 403, error: "Bekleme odasındasınız." };
    const emoji = String(action.emoji || "");
    if (!["👍", "👏", "❓", "🎉"].includes(emoji)) return { ok: false, status: 400, error: "Geçersiz tepki." };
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
    if (typeof action.screenSharing === "boolean") {
      room.screenSharing = action.screenSharing;
      if (!action.screenSharing && room.stageMode === "screen") room.stageMode = "board";
    }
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
    };
    const allowed = ["pen", "highlighter", "line", "arrow", "rect", "ellipse", "stamp", "text"];
    if (!allowed.includes(clean.tool)) return { ok: false, status: 400, error: "Geçersiz araç." };
    room.strokes.push(clean);
    room.redo = room.redo.filter((item) => item.authorId !== actor.id);
    if (room.strokes.length > 1500) room.strokes.splice(0, room.strokes.length - 1500);
    room.cursors = room.cursors.filter((c) => c.authorId !== actor.id);
    broadcast(room);
    return { ok: true };
  }

  if (type === "erase") {
    if (!canDraw(room, actor)) return { ok: false, status: 403, error: "Kalem izniniz yok." };
    const x = clamp01(action.x);
    const y = clamp01(action.y);
    const radius = 0.03;
    room.strokes = room.strokes.filter((stroke) => {
      if (actor.role !== "teacher" && stroke.authorId !== actor.id) return true;
      return !stroke.points.some((p) => Math.hypot(p.x - x, p.y - y) < radius);
    });
    broadcast(room);
    return { ok: true };
  }

  if (type === "undo" || type === "redo") {
    if (!canDraw(room, actor)) return { ok: false, status: 403, error: "Kalem izniniz yok." };
    if (type === "undo") {
      for (let i = room.strokes.length - 1; i >= 0; i -= 1) {
        if (room.strokes[i].authorId === actor.id) {
          const [removed] = room.strokes.splice(i, 1);
          room.redo.push(removed);
          break;
        }
      }
    } else {
      for (let i = room.redo.length - 1; i >= 0; i -= 1) {
        if (room.redo[i].authorId === actor.id) {
          const [restored] = room.redo.splice(i, 1);
          room.strokes.push(restored);
          break;
        }
      }
    }
    broadcast(room);
    return { ok: true };
  }

  if (type === "clear") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    const scope = String(action.scope || "");
    if (scope === "mine") room.strokes = room.strokes.filter((s) => s.authorId !== actor.id);
    else if (scope === "students") room.strokes = room.strokes.filter((s) => s.authorId === actor.id);
    else if (scope === "all") room.strokes = [];
    else return { ok: false, status: 400, error: "Geçersiz silme seçeneği." };
    room.redo = [];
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
    actor.publishSessionId = sessionId;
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

  if (type === "quizStart") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    const count = Math.min(40, Math.max(1, Number(action.count) || 5));
    const timer = normalizeTimer(action.timer);
    room.quiz = {
      active: true,
      finished: false,
      speedBonus: Boolean(action.speedBonus),
      plannedCount: count,
      questions: [newQuestion(0, timer)],
      currentIndex: 0,
    };
    scheduleDemoAnswers(room);
    broadcast(room);
    return { ok: true };
  }

  if (type === "quizLock") {
    const denied = requireTeacher(room, actor);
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
    const choice = String(action.choice || "") as Choice;
    if (!CHOICES.includes(choice)) return { ok: false, status: 400, error: "Geçersiz şık." };
    if (question.answers[actor.id]) return { ok: false, status: 409, error: "Yanıtınız zaten alındı." };
    question.answers[actor.id] = { choice, at: Date.now() };
    broadcast(room);
    return { ok: true };
  }

  if (type === "quizCorrect") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    const question = currentQuestion(room);
    if (!question) return { ok: false, status: 400, error: "Açık soru yok." };
    const choice = String(action.choice || "") as Choice;
    if (!CHOICES.includes(choice)) return { ok: false, status: 400, error: "Geçersiz şık." };
    question.locked = true;
    question.correct = choice;
    broadcast(room);
    return { ok: true };
  }

  if (type === "quizNext") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    if (!room.quiz.active) return { ok: false, status: 400, error: "Test açık değil." };
    const timer = normalizeTimer(action.timer ?? currentQuestion(room)?.timer ?? 0);
    const nextIndex = room.quiz.questions.length;
    room.quiz.questions.push(newQuestion(nextIndex, timer));
    room.quiz.currentIndex = nextIndex;
    room.quiz.plannedCount = Math.max(room.quiz.plannedCount, nextIndex + 1);
    scheduleDemoAnswers(room);
    broadcast(room);
    return { ok: true };
  }

  if (type === "quizFinish") {
    const denied = requireTeacher(room, actor);
    if (denied) return { ok: false, status: 403, error: denied };
    room.quiz.active = false;
    room.quiz.finished = true;
    broadcast(room);
    return { ok: true };
  }

  if (type === "quizBonus") {
    const denied = requireTeacher(room, actor);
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

function newQuestion(index: number, timer: TimerOption): QuizQuestion {
  return {
    id: newId(8),
    index,
    timer,
    startedAt: Date.now(),
    locked: false,
    correct: null,
    answers: {},
  };
}

export function scoreboard(room: Room) {
  const students = [...room.participants.values()].filter((p) => p.role === "student" && p.admitted);
  return students
    .map((student) => {
      let correct = 0;
      let wrong = 0;
      let blank = 0;
      let score = 0;
      for (const question of room.quiz.questions) {
        if (!question.correct) continue;
        const answer = question.answers[student.id];
        if (!answer) {
          blank += 1;
          continue;
        }
        if (answer.choice === question.correct) {
          correct += 1;
          let points = 1000;
          if (room.quiz.speedBonus && question.timer > 0) {
            const elapsed = Math.max(0, answer.at - question.startedAt);
            const remain = Math.max(0, question.timer * 1000 - elapsed);
            points += Math.round((remain / (question.timer * 1000)) * 500);
          }
          score += points;
        } else {
          wrong += 1;
        }
      }
      return { id: student.id, name: student.name, correct, wrong, blank, score };
    })
    .sort((a, b) => b.score - a.score || b.correct - a.correct || a.name.localeCompare(b.name, "tr"));
}

export function teacherToken(room: Room): string {
  return room.teacherToken;
}

export function setPublishSession(roomId: string, participantId: string, sessionId: string): boolean {
  const room = getRoom(roomId);
  const actor = room?.participants.get(participantId);
  if (!room || !actor) return false;
  actor.publishSessionId = sessionId;
  broadcast(room);
  return true;
}

export type StoredRoom = Omit<Room, "participants" | "banned" | "listeners" | "demoTimers" | "sessionCreates"> & {
  participants: [string, Participant][];
  banned: string[];
  sessionCreates: [string, number][];
};

export function exportRooms(): StoredRoom[] {
  sweepRooms();
  return [...rooms().values()].map((room) => ({
    id: room.id,
    demo: room.demo,
    pinHash: room.pinHash,
    locked: room.locked,
    waitingRoom: room.waitingRoom,
    chatMode: room.chatMode,
    muteAll: room.muteAll,
    studentsCannotUnmute: room.studentsCannotUnmute,
    classPen: room.classPen,
    stageMode: room.stageMode,
    boardMode: room.boardMode,
    screenSharing: room.screenSharing,
    startedAt: room.startedAt,
    teacherId: room.teacherId,
    teacherToken: room.teacherToken,
    participants: [...room.participants.entries()],
    banned: [...room.banned],
    strokes: room.strokes,
    redo: room.redo,
    chat: room.chat,
    quiz: room.quiz,
    reactions: room.reactions,
    lasers: room.lasers,
    cursors: room.cursors,
    lastActiveAt: room.lastActiveAt,
    sessionCreates: [...room.sessionCreates.entries()],
  }));
}

export function importRooms(rows: StoredRoom[]) {
  for (const room of rooms().values()) {
    for (const timer of room.demoTimers) clearTimeout(timer);
  }
  rooms().clear();
  for (const row of rows) {
    rooms().set(row.id, {
      ...row,
      participants: new Map(row.participants),
      banned: new Set(row.banned),
      listeners: new Map(),
      demoTimers: [],
      sessionCreates: new Map(row.sessionCreates),
    });
  }
}
