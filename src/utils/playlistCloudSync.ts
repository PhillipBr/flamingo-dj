export type PlaylistSyncRecord = {
  flamingoPlaylistId: string;
  flamingoPlaylistName: string;

  spotifyPlaylistId:
    | string
    | null;

  spotifyPlaylistName:
    | string
    | null;

  trackIds: string[];

  lastDirection:
    | "spotify_to_flamingo"
    | "flamingo_to_spotify"
    | "create_spotify"
    | "party_sort"
    | null;

  lastSyncedAt:
    | string
    | null;
};

const STORAGE_PREFIX =
  "flamingo-dj-playlist-sync-v2:";

function storageKey(
  playlistId: string,
): string {
  return (
    STORAGE_PREFIX +
    playlistId
  );
}

function sanitizeTrackIds(
  value: unknown,
): string[] {
  if (
    !Array.isArray(
      value,
    )
  ) {
    return [];
  }

  return Array.from(
    new Set(
      value
        .map(
          (item) =>
            String(
              item ??
                "",
            ).trim(),
        )
        .filter(Boolean),
    ),
  );
}

function normalizeRecord(
  value:
    Partial<PlaylistSyncRecord>,
): PlaylistSyncRecord {
  return {
    flamingoPlaylistId:
      String(
        value.flamingoPlaylistId ??
          "",
      ),

    flamingoPlaylistName:
      String(
        value.flamingoPlaylistName ??
          "",
      ),

    spotifyPlaylistId:
      value.spotifyPlaylistId
        ? String(
            value.spotifyPlaylistId,
          )
        : null,

    spotifyPlaylistName:
      value.spotifyPlaylistName
        ? String(
            value.spotifyPlaylistName,
          )
        : null,

    trackIds:
      sanitizeTrackIds(
        value.trackIds,
      ),

    lastDirection:
      value.lastDirection ??
      null,

    lastSyncedAt:
      value.lastSyncedAt ??
      null,
  };
}

export function loadPlaylistSyncLocal(
  playlistId: string,
): PlaylistSyncRecord | null {
  try {
    const raw =
      window.localStorage.getItem(
        storageKey(
          playlistId,
        ),
      );

    if (!raw) {
      return null;
    }

    return normalizeRecord(
      JSON.parse(
        raw,
      ) as
        Partial<PlaylistSyncRecord>,
    );
  } catch {
    return null;
  }
}

export function savePlaylistSyncLocal(
  record:
    PlaylistSyncRecord,
): void {
  window.localStorage.setItem(
    storageKey(
      record.flamingoPlaylistId,
    ),

    JSON.stringify(
      normalizeRecord(
        record,
      ),
    ),
  );
}
