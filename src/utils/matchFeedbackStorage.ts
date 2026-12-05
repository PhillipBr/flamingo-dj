import type {
  MatchFeedbackRecord,
  MatchHumanRating,
} from "../types/matchV2";

const STORAGE_KEY = "flamingo-dj-match-feedback-v2";

function validRating(value: unknown): value is MatchHumanRating {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

export function loadMatchFeedbackLocal(): MatchFeedbackRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter(
      (item): item is MatchFeedbackRecord =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof item.sourceTrackId === "string" &&
        typeof item.targetTrackId === "string" &&
        validRating(item.rating),
    );
  } catch {
    return [];
  }
}

function saveLocal(records: MatchFeedbackRecord[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

function upsertLocal(record: MatchFeedbackRecord): MatchFeedbackRecord[] {
  const current = loadMatchFeedbackLocal();

  const index = current.findIndex(
    (item) =>
      item.sourceTrackId === record.sourceTrackId &&
      item.targetTrackId === record.targetTrackId &&
      item.sourcePlaylistId === record.sourcePlaylistId &&
      item.targetPlaylistId === record.targetPlaylistId,
  );

  const next = [...current];

  if (index >= 0) {
    next[index] = {
      ...record,
      createdAt: current[index].createdAt,
    };
  } else {
    next.push(record);
  }

  saveLocal(next);
  return next;
}

export function saveMatchRating(args: {
  sourceTrackId: string;
  targetTrackId: string;
  sourcePlaylistId: string | null;
  targetPlaylistId: string | null;
  rating: MatchHumanRating;
  technicalScore: number;
  bpmScore: number;
  keyScore: number;
  energyScore: number;
}): MatchFeedbackRecord[] {
  const now = new Date().toISOString();

  const record: MatchFeedbackRecord = {
    ...args,
    createdAt: now,
    updatedAt: now,
  };

  return upsertLocal(record);
}
