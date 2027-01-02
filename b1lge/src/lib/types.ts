export type Role = "teacher" | "student";
export type ChatMode = "closed" | "teacher" | "open";
export type Choice = "A" | "B" | "C" | "D" | "E";
export type QuestionKind = "abcd" | "abcde" | "blank";
export type BoardMode = "light" | "dark" | "grid";
export type StageMode = "screen" | "board";
export type TimerOption = 0 | 30 | 60;
export type ViewMode = "speaker" | "gallery" | "content" | "side";
export type PresenterLayout = "content" | "shoulder" | "background" | "side";

export type Point = { x: number; y: number };

export type Stroke = {
  id: string;
  authorId: string;
  authorName: string;
  tool: "pen" | "highlighter" | "line" | "arrow" | "rect" | "ellipse" | "stamp" | "text" | "ruler";
  color: string;
  width: number;
  points: Point[];
  text?: string;
  stamp?: "check" | "cross" | "star";
  at?: number;
};

export type Participant = {
  id: string;
  name: string;
  role: Role;
  admitted: boolean;
  muted: boolean;
  cameraOff: boolean;
  handRaised: boolean;
  handAt: number | null;
  canDraw: boolean;
  canQuiz: boolean;
  pinned: boolean;
  speaking: boolean;
  micRequest: boolean;
  cameraRequest: boolean;
  simulated: boolean;
  joinedAt: number;
  publishSessionId: string | null;
  tracks: { camera?: string; mic?: string; screen?: string; screenAudio?: string };
};

export type ChatMessage = {
  id: string;
  authorId: string;
  authorName: string;
  role: Role;
  text: string;
  at: number;
};

export type QuizAnswer = {
  choice?: Choice;
  text?: string;
  accepted?: boolean;
  at: number;
};

export type PodiumMode = "each" | "every" | "end";

export type QuizQuestion = {
  id: string;
  index: number;
  kind: QuestionKind;
  timer: TimerOption;
  startedAt: number;
  locked: boolean;
  graded: boolean;
  correct: Choice | null;
  answers: Record<string, QuizAnswer>;
  prompt: string;
  options: Partial<Record<Choice, string>>;
  snapshot: string | null;
};

export type QuizState = {
  active: boolean;
  finished: boolean;
  speedBonus: boolean;
  plannedCount: number;
  questions: QuizQuestion[];
  archive: QuizQuestion[];
  currentIndex: number;
  showingBoard: boolean;
  presentation: "mini" | "full";
  podiumOn: boolean;
  podiumMode: PodiumMode;
  podiumEvery: number;
  timesPublished: boolean;
};

export type ScoreRow = {
  id: string;
  name: string;
  correct: number;
  wrong: number;
  blank: number;
  score: number;
  delta: number;
  rank: number;
  rankGain: number;
};

export type AnswerTimeRow = {
  question: number;
  id: string;
  name: string;
  ms: number;
  choice?: Choice;
  text?: string;
};

export type FocusState = {
  running: boolean;
  endsAt: number | null;
  remainingMs: number;
  durationMs: number;
};

export type Reaction = {
  id: string;
  emoji: string;
  authorName: string;
  at: number;
};

export type Laser = {
  authorId: string;
  authorName: string;
  x: number;
  y: number;
  at: number;
};

export type CursorBadge = {
  authorId: string;
  authorName: string;
  x: number;
  y: number;
  at: number;
};

export type Caption = {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  at: number;
};

export type RoomPublic = {
  id: string;
  alias: string;
  lessonTitle: string;
  frozenFrame: string | null;
  focus: FocusState;
  demo: boolean;
  ended: boolean;
  locked: boolean;
  waitingRoom: boolean;
  hasPin: boolean;
  chatMode: ChatMode;
  muteAll: boolean;
  studentsCannotUnmute: boolean;
  studentsCannotCamera: boolean;
  inviteCode: string;
  classPen: boolean;
  stageMode: StageMode;
  boardMode: BoardMode;
  boardOpen: boolean;
  boardRev: number;
  boardPage: number;
  boardPageCount: number;
  screenSharing: boolean;
  viewMode: ViewMode;
  viewForced: boolean;
  presenterLayout: PresenterLayout;
  startedAt: number;
  teacherId: string;
  coachId: string | null;
  participants: Participant[];
  waiting: { id: string; name: string; joinedAt: number }[];
  strokes: Stroke[];
  chat: ChatMessage[];
  quiz: QuizState;
  reactions: Reaction[];
  lasers: Laser[];
  cursors: CursorBadge[];
  captions: Caption[];
  you: {
    id: string;
    role: Role;
    admitted: boolean;
    name: string;
  } | null;
  kicked: boolean;
  scores: ScoreRow[];
  scoreReveal: boolean;
  showPodium: boolean;
  awards: { climber: ScoreRow | null; scorer: ScoreRow | null };
  answerTimes: AnswerTimeRow[] | null;
  distribution: Partial<Record<Choice, number>> | null;
  markedCount: number;
  studentCount: number;
};

export const MAX_STUDENTS = 10;
export const MAX_PARTICIPANTS = 11;
export const CHOICES: Choice[] = ["A", "B", "C", "D", "E"];
