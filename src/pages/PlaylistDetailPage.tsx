import { normalizeHarmonicKey } from "../components/harmonic/harmonicUtils";
import {
  ArrowLeft,
  Filter,
  Search,
  Sparkles,
} from "lucide-react";

import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from "react";

import {
  Link,
  useParams,
} from "react-router-dom";

import CopyMoveTracksModal, {
  type TransferMode,
} from "../components/playlists/CopyMoveTracksModal";

const SpotifyPlaylistSyncPanel = lazy(() => import("../components/spotify/SpotifyPlaylistSyncPanel"));

import { getCategoryTrackIds, getPlaylistCategories } from "../data/playlistCategories";
import playlistSpotifyLinks from "../data/JSON/config/playlist-spotify-links.json";

import {
  loadPlaylistSyncLocal,
} from "../utils/playlistCloudSync";

import BulkActionsBar from "../components/tracks/BulkActionsBar";
import ColumnManager from "../components/tracks/ColumnManager";
import CurrentSetPanel from "../components/tracks/CurrentSetPanel";
import SaveCurrentSetModal from "../components/tracks/SaveCurrentSetModal";
import SetTrackPickerModal from "../components/tracks/SetTrackPickerModal";
import SetAnalysisPanel from "../components/tracks/SetAnalysisPanel";
const PlaylistRepairPanel = lazy(() => import("../components/tracks/PlaylistRepairPanel"));
import SetJourneyPanel from "../components/tracks/SetJourneyPanel";
import MatchSongsPanel from "../components/tracks/MatchSongsPanel";
import SetlistGeneratorModal from "../components/tracks/SetlistGeneratorModal";
import TrackContextMenu from "../components/tracks/TrackContextMenu";
import TrackDetailsPanel from "../components/tracks/TrackDetailsPanel";
import TrackFiltersPanel from "../components/tracks/TrackFiltersPanel";

import { usePlayedTracks } from "../hooks/usePlayedTracks";
import { exportPlayedSessionExcel } from "../utils/sessionExcel";
import TracksTable, {
  type TrackSortDirection,
  type TrackSortField,
} from "../components/tracks/TracksTable";

import {
  DEFAULT_VISIBLE_TRACK_COLUMNS,
  LOCKED_TRACK_COLUMNS,
  TRACK_COLUMNS,
} from "../config/trackColumns";

import type { Playlist } from "../types/playlist";
import type { CurrentSet } from "../types/setlist";
import type {
  SetlistEventPlan,
  SetlistInsertMode,
} from "../types/setlistGenerator";
import type { SetEditorRequest } from "../types/setEditor";
import type { Track } from "../types/track";
import type { TrackColumnId } from "../types/trackColumn";

import {
  EMPTY_TRACK_FILTERS,
  type TrackFilters,
} from "../types/trackFilters";


import {
  loadPlaylists,
  savePlaylists,
} from "../utils/playlistStorage";

import {
  createCurrentSetItem,
  loadCurrentSet,
  saveCurrentSet,
} from "../utils/currentSetStorage";

import {
  loadEventPlan,
  saveEventPlan,
} from "../utils/eventPlanStorage";

import {
  loadTracks,
  saveTracks,
} from "../utils/trackStorage";

import {
  sanitizeTrackFilters,
  trackMatchesFilters,
} from "../utils/trackFilters";


import { sortTracks } from "../utils/trackSorting";


import { useLazyTrackExtras } from "../hooks/useLazyTrackExtras";

type ContextMenuState = {
  track: Track;
  x: number;
  y: number;
} | null;

const COLUMN_STORAGE_KEY =
  "flamingo-dj-visible-track-columns-v8";

const FILTER_STORAGE_KEY =
  "flamingo-dj-advanced-track-filters";

// Visual-only default: all SongIDs remain in the playlist, Match and Search.

function isTrackColumnId(
  value: unknown,
): value is TrackColumnId {
  return (
    typeof value === "string" &&
    TRACK_COLUMNS.some(
      (column) =>
        column.id === value,
    )
  );
}

function loadVisibleColumns(): TrackColumnId[] {
  try {
    const storedValue =
      localStorage.getItem(
        COLUMN_STORAGE_KEY,
      );

    if (!storedValue) {
      return [
        ...DEFAULT_VISIBLE_TRACK_COLUMNS,
      ];
    }

    const parsedValue: unknown =
      JSON.parse(storedValue);

    if (!Array.isArray(parsedValue)) {
      return [
        ...DEFAULT_VISIBLE_TRACK_COLUMNS,
      ];
    }

    const validColumns =
      parsedValue.filter(
        isTrackColumnId,
      );

    const columnsWithRequiredFields =
      Array.from(
        new Set([
          ...LOCKED_TRACK_COLUMNS,
          ...validColumns,
        ]),
      );

    return TRACK_COLUMNS
      .filter((column) =>
        columnsWithRequiredFields.includes(
          column.id,
        ),
      )
      .map(
        (column) =>
          column.id,
      );
  } catch {
    return [
      ...DEFAULT_VISIBLE_TRACK_COLUMNS,
    ];
  }
}

function loadTrackFilters(): TrackFilters {
  try {
    const storedValue =
      localStorage.getItem(
        FILTER_STORAGE_KEY,
      );

    if (!storedValue) {
      return {
        ...EMPTY_TRACK_FILTERS,
      };
    }

    const parsedValue: unknown =
      JSON.parse(storedValue);

    return sanitizeTrackFilters(
      parsedValue,
    );
  } catch {
    return {
      ...EMPTY_TRACK_FILTERS,
    };
  }
}


export default function PlaylistDetailRoute() {
  const { playlistId, categoryId } = useParams();
  return <PlaylistDetailPage key={categoryId ? "category:" + categoryId : playlistId}
    routePlaylistId={playlistId} categoryId={categoryId} />;
}

function PlaylistDetailPage({ routePlaylistId, categoryId }: {
  routePlaylistId?: string;
  categoryId?: string;
}) {
  const categoryPlaylistId = categoryId ? "/category/" + categoryId : undefined;
  const playlistId = categoryPlaylistId ?? routePlaylistId;
  const [{ category, initialPlaylists }] = useState(() => {
    const saved = loadPlaylists();
    const category = categoryId
      ? getPlaylistCategories(saved).find(({ id }) => id === categoryId)
      : undefined;
    if (!category || !categoryPlaylistId) return { category, initialPlaylists: saved };

    const members = category.playlists.map((member) => {
      const localIds = loadPlaylistSyncLocal(member.id)?.trackIds;
      return localIds?.length ? { ...member, trackIds: localIds } : member;
    });
    const combined: Playlist = {
      id: categoryPlaylistId,
      name: category.name,
      description: "All tracks from the playlists in this category.",
      category: "Category",
      trackIds: getCategoryTrackIds(members),
      updatedAt: "",
    };
    return { category, initialPlaylists: [...saved, combined] };
  });

  const [
    playlists,
    setPlaylists,
  ] = useState<Playlist[]>(initialPlaylists);

  const [
    tracks,
    setTracks,
  ] = useState<Track[]>(
    loadTracks,
  );

  const played = usePlayedTracks();
  const [liveSessionOpen, setLiveSessionOpen] = useState(false);
  const [spotifyPanelOpen, setSpotifyPanelOpen] = useState(false);
  const [activeLiveTrackId, setActiveLiveTrackId] = useState<string | null>(null);
  const [liveMessage, setLiveMessage] = useState("");

  const togglePlayedForTrack = (track: Track) => {
    const origin = playlists.find((candidate) => candidate.trackIds.includes(track.id));
    played.togglePlayed(track, playlist?.name ?? origin?.name ?? "Unknown Playlist");
  };
  const handleSavePlayedExcel = async () => {
    if (!played.entries.length) { setLiveMessage("No played tracks to export."); return; }
    try {
      await exportPlayedSessionExcel(played.entries, played.startedAt);
      setLiveMessage(`Exported ${played.entries.length} played tracks.`);
    } catch (error) {
      setLiveMessage(`Excel export failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  const handleLogAgain = () => {
    const track = playlistTracks.find((item) => item.id === activeLiveTrackId)
      ?? playlistTracks.find((item) => selectedTrackIds.includes(item.id));
    if (!played.active) { setLiveMessage("Open Live Session and start recording first."); return; }
    if (track) played.logAgain(track, playlist?.name ?? "Unknown Playlist");
    else setLiveMessage("Select a track first.");
  };

  const handleSaveLivePlaylist = () => {
    if (!played.entries.length) { setLiveMessage("No recorded tracks to save."); return; }
    const trackById = new Map(tracks.map((track) => [track.id, track]));
    const bySongId = new Map(tracks.map((track) => [track.externalSongId || track.id, track.id]));
    const ids = Array.from(new Set(played.entries.map((entry) => {
      if (entry.trackId && trackById.has(entry.trackId)) return entry.trackId;
      return bySongId.get(entry.songId) ?? null;
    }).filter((id): id is string => Boolean(id))));
    if (!ids.length) { setLiveMessage("No recorded SongIDs could be resolved in the catalog."); return; }
    const suggestedName = `LIVE SESSION ${new Date().toISOString().slice(0, 10)}`;
    const name = window.prompt("Playlist name for this Live Session:", suggestedName)?.trim();
    if (!name) return;
    const existing = playlists.find((item) => item.id !== categoryPlaylistId && item.name.toLowerCase() === name.toLowerCase());
    if (existing && !window.confirm(`Replace existing playlist "${existing.name}" with ${ids.length} tracks?`)) return;
    const nextPlaylist: Playlist = {
      id: existing?.id ?? `live-session-${Date.now()}`,
      name, description: "Recorded Live Session playlist", category: "DJ LIVE SESSION",
      trackIds: ids, updatedAt: "Today",
    };
    setPlaylists((current) => existing
      ? current.map((item) => item.id === existing.id ? nextPlaylist : item)
      : [nextPlaylist, ...current]);
    setLiveMessage(`Saved playlist "${name}" with ${ids.length} unique tracks.`);
  };

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [focusTrackId, setFocusTrackId] = useState<string | null>(null);
  const [
    searchTerm,
    setSearchTerm,
  ] = useState("");

  // Confirming a track follows the harmonic filter only if the wheel
  // already has an active key. The wheel and table own this separate filter.
  function confirmTrackNavigation(trackId: string) {
    const chosenTrack = playlistOrderedTracks.find((track) => track.id === trackId);
    if (chosenTrack?.musicalKey) {
      const storedKey = (() => {
        try { return window.localStorage.getItem("flamingo-dj-harmonic-filter-v1"); }
        catch { return null; }
      })();
      if (storedKey) {
        const nextKey = normalizeHarmonicKey(chosenTrack.musicalKey);
        if (nextKey) {
          try { window.localStorage.setItem("flamingo-dj-harmonic-filter-v1", nextKey); }
          catch { /* storage may be unavailable */ }
          window.dispatchEvent(new CustomEvent("flamingo-dj-harmonic-filter", { detail: { key: nextKey } }));
          setAdvancedFilters((current) => current.musicalKey === "all" ? current : { ...current, musicalKey: chosenTrack.musicalKey! });
        }
      }
    }
    setSelectedTrackIds([trackId]);
    setLastSelectedTrackId(trackId);
    setFocusTrackId(trackId);
    setSearchTerm("");
    searchInputRef.current?.blur();
  }

  function chooseTrackFromSearch(trackId: string) {
    confirmTrackNavigation(trackId);
  }


  const [
    genreFilter,
    setGenreFilter,
  ] = useState("all");

  const [
    advancedFilters,
    setAdvancedFilters,
  ] = useState<TrackFilters>(
    loadTrackFilters,
  );


  const [
    selectedTrackIds,
    setSelectedTrackIds,
  ] = useState<string[]>([]);

  const [
    lastSelectedTrackId,
    setLastSelectedTrackId,
  ] = useState<string | null>(
    null,
  );

  const [
    detailsTrackId,
    setDetailsTrackId,
  ] = useState<string | null>(
    null,
  );

  const [
    matchTrackId,
    setMatchTrackId,
  ] = useState<string | null>(
    null,
  );

  const [
    spotifyTrackId,
    setSpotifyTrackId,
  ] = useState<string | null>(
    null,
  );

  // F opens Search. Escape restores the playlist; Enter selects a result.
  useEffect(() => {
    const handleSearchShortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
      if (matchTrackId || detailsTrackId || spotifyTrackId) return;
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.closest("input, textarea, select, [contenteditable='true'], [role='dialog']")) return;
      if (event.key.toLowerCase() !== "f") return;
      event.preventDefault();
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    };
    window.addEventListener("keydown", handleSearchShortcut);
    return () => window.removeEventListener("keydown", handleSearchShortcut);
  }, [matchTrackId, detailsTrackId, spotifyTrackId]);

  const spotifyWindowRef =
    useRef<Window | null>(
      null,
    );

  const [
    currentSet,
    setCurrentSet,
  ] = useState<CurrentSet>(
    loadCurrentSet,
  );

  const [
    eventPlan,
    setEventPlan,
  ] =
    useState<SetlistEventPlan | null>(
      loadEventPlan,
    );

  const [
    isCurrentSetOpen,
    setIsCurrentSetOpen,
  ] = useState(false);

  const [
    isSetAnalysisOpen,
    setIsSetAnalysisOpen,
  ] = useState(false);

  const [
    isPlaylistRepairOpen,
    setIsPlaylistRepairOpen,
  ] = useState(false);

  const [
    isSetJourneyOpen,
    setIsSetJourneyOpen,
  ] = useState(false);

  const [
    isSaveCurrentSetOpen,
    setIsSaveCurrentSetOpen,
  ] = useState(false);

  const [
    setEditorRequest,
    setSetEditorRequest,
  ] =
    useState<SetEditorRequest | null>(
      null,
    );

  const [
    isSetlistGeneratorOpen,
    setIsSetlistGeneratorOpen,
  ] = useState(false);

  const [
    contextMenu,
    setContextMenu,
  ] =
    useState<ContextMenuState>(
      null,
    );

  const [
    sortField,
    setSortField,
  ] =
    useState<TrackSortField | null>(
      null,
    );

  const [
    sortDirection,
    setSortDirection,
  ] =
    useState<TrackSortDirection | null>(
      null,
    );

  const [
    visibleColumns,
    setVisibleColumns,
  ] = useState<TrackColumnId[]>(
    loadVisibleColumns,
  );

  const [
    transferMode,
    setTransferMode,
  ] =
    useState<TransferMode | null>(
      null,
    );

  const playlist =
    playlists.find(
      (item) =>
        item.id === playlistId,
    );


  const legacySpotifyLink =
    useMemo(() => {
      if (!playlist) {
        return {
          spotifyPlaylistId:
            null,

          spotifyPlaylistName:
            null,
        };
      }

      const config =
        playlistSpotifyLinks as {
          playlists?: Record<
            string,
            {
              spotifyPlaylistId?: string;
              spotifyPlaylistName?: string;
            }
          >;
        };

      const link =
        config.playlists?.[
          playlist.name
        ];

      return {
        spotifyPlaylistId:
          link?.spotifyPlaylistId ??
          null,

        spotifyPlaylistName:
          link?.spotifyPlaylistName ??
          null,
      };
    }, [
      playlist,
    ]);

  /*
   * Persistent curated Play Order.
   *
   * GitHub JSON remains the baseline source.
   * A local/Supabase saved trackIds override is applied after load.
   *
   * This preserves:
   * - Spotify Pull membership/order
   * - Party Sort order
   * - Push-created Spotify association
   * across refreshes.
   */
  useEffect(() => {
    if (
      !playlistId || categoryPlaylistId
    ) {
      return;
    }

    const applyTrackIds = (trackIds: string[]) => {
      if (!trackIds.length) return;
      setPlaylists((current) => {
        const index = current.findIndex((item) => item.id === playlistId);
        const playlist = current[index];
        if (!playlist || (
          playlist.trackIds.length === trackIds.length &&
          playlist.trackIds.every((id, position) => id === trackIds[position])
        )) return current;

        const next = [...current];
        next[index] = { ...playlist, trackIds, updatedAt: "Synced" };
        return next;
      });
    };

    const local = loadPlaylistSyncLocal(playlistId);
    if (local) applyTrackIds(local.trackIds);
  }, [categoryPlaylistId, playlistId]);

  const isGeneratedPlaylist =
    useMemo(() => {
      if (!playlist) {
        return false;
      }

      const category =
        String(
          playlist.category ?? "",
        )
          .trim()
          .toLowerCase();

      const description =
        String(
          playlist.description ?? "",
        )
          .trim()
          .toLowerCase();

      const keywords =
        Array.isArray(
          playlist.keywords,
        )
          ? playlist.keywords.map(
              (keyword) =>
                String(keyword)
                  .trim()
                  .toLowerCase(),
            )
          : [];

      return (
        category ===
          "flamingo generated" ||
        description.startsWith(
          "flamingo generated",
        ) ||
        keywords.includes(
          "flamingo-generated",
        ) ||
        keywords.includes(
          "playlist-creator",
        )
      );
    }, [
      playlist,
    ]);


  useLazyTrackExtras({
    tracks,
    setTracks,
    visibleColumns,
    playlistTrackIds: playlist?.trackIds,
    detailTrackId: detailsTrackId ?? spotifyTrackId,
    genreFilter,
    advancedFilters,
    searchTerm,
  });

  // Build one catalog index per catalog revision, instead of rebuilding it
  // separately for Play Order and Current Set on every render.
  const trackById = useMemo(
    () => new Map(tracks.map((track) => [track.id, track] as const)),
    [tracks],
  );

  const playlistOrderedTracks = useMemo(() => {
    if (!playlist) return [];
    return playlist.trackIds
      .map((id) => trackById.get(id))
      .filter((track): track is Track => track !== undefined);
  }, [playlist, trackById]);

  // Same membership as the previous implementation, in catalog order.
  const playlistTracks = useMemo(() => {
    if (!playlist) return [];
    const ids = new Set(playlist.trackIds);
    return tracks.filter((track) => ids.has(track.id));
  }, [playlist, tracks]);

  const selectedDetailsTrack =
    playlistTracks.find(
      (track) =>
        track.id ===
        detailsTrackId,
    ) ?? null;

  const selectedMatchTrack =
    playlistTracks.find(
      (track) =>
        track.id ===
        matchTrackId,
    ) ?? null;

  useEffect(() => {
    if (!spotifyTrackId) {
      return;
    }

    const spotifyTrack =
      tracks.find(
        (track) =>
          track.id ===
          spotifyTrackId,
      );

    if (
      !spotifyTrack ||
      !spotifyTrack.spotifyUrl
    ) {
      return;
    }

    const pendingWindow =
      spotifyWindowRef.current;

    if (
      pendingWindow &&
      !pendingWindow.closed
    ) {
      pendingWindow.location.href =
        spotifyTrack.spotifyUrl;
    } else {
      window.open(
        spotifyTrack.spotifyUrl,
        "_blank",
        "noopener,noreferrer",
      );
    }

    spotifyWindowRef.current =
      null;

    setSpotifyTrackId(
      null,
    );
  }, [
    spotifyTrackId,
    tracks,
  ]);


  const currentSetTracks = useMemo(() =>
    currentSet.items
      .map((item) => trackById.get(item.trackId))
      .filter((track): track is Track => track !== undefined),
    [currentSet.items, trackById],
  );

  const selectedTrackIdSet =
    useMemo(
      () =>
        new Set(
          selectedTrackIds,
        ),
      [selectedTrackIds],
    );


  useEffect(() => {
    setSelectedTrackIds([]);
    setLastSelectedTrackId(
      null,
    );

    if (
      isGeneratedPlaylist
    ) {
      setSortField(
        null,
      );

      setSortDirection(
        null,
      );

      return;
    }

    setSortField(
      "spotifyPopularity",
    );

    setSortDirection(
      "desc",
    );
  }, [
    playlistId,
    isGeneratedPlaylist,
  ]);

  useEffect(() => {
    savePlaylists(categoryPlaylistId
      ? playlists.filter(({ id }) => id !== categoryPlaylistId)
      : playlists);
  }, [categoryPlaylistId, playlists]);

  useEffect(() => {
    saveTracks(
      tracks,
    );
  }, [tracks]);

  useEffect(() => {
    saveCurrentSet(
      currentSet,
    );
  }, [currentSet]);

  useEffect(() => {
    saveEventPlan(
      eventPlan,
    );
  }, [eventPlan]);

  useEffect(() => {
    localStorage.setItem(
      COLUMN_STORAGE_KEY,
      JSON.stringify(
        visibleColumns,
      ),
    );
  }, [visibleColumns]);

  useEffect(() => {
    localStorage.setItem(
      FILTER_STORAGE_KEY,
      JSON.stringify(
        advancedFilters,
      ),
    );
  }, [advancedFilters]);

  useEffect(() => {
    function closeContextMenu() {
      setContextMenu(null);
    }

    function handleEscape(
      event: KeyboardEvent,
    ) {
      if (
        event.key !== "Escape"
      ) {
        return;
      }

      setContextMenu(null);
      setDetailsTrackId(null);
      setMatchTrackId(null);
      setSpotifyTrackId(null);

      if (
        spotifyWindowRef.current &&
        !spotifyWindowRef.current.closed
      ) {
        spotifyWindowRef.current.close();
      }

      spotifyWindowRef.current =
        null;

      setTransferMode(null);
      setIsSaveCurrentSetOpen(false);
      setSetEditorRequest(null);
      setIsSetlistGeneratorOpen(false);
      setIsSetAnalysisOpen(false);
      setIsPlaylistRepairOpen(false);
      setIsSetJourneyOpen(false);
    }

    window.addEventListener(
      "click",
      closeContextMenu,
    );

    window.addEventListener(
      "resize",
      closeContextMenu,
    );

    window.addEventListener(
      "keydown",
      handleEscape,
    );

    return () => {
      window.removeEventListener(
        "click",
        closeContextMenu,
      );

      window.removeEventListener(
        "resize",
        closeContextMenu,
      );

      window.removeEventListener(
        "keydown",
        handleEscape,
      );
    };
  }, []);

  useEffect(() => {
    const existingTrackIds =
      new Set(
        playlistTracks.map(
          (track) =>
            track.id,
        ),
      );

    setSelectedTrackIds(
      (currentIds) =>
        currentIds.filter(
          (trackId) =>
            existingTrackIds.has(
              trackId,
            ),
        ),
    );
  }, [playlistTracks]);

  const availableGenres =
    useMemo(() => {
      return Array.from(
        new Set(
          playlistTracks
            .map(
              (track) =>
                track.genre,
            )
            .filter(
              (
                genre,
              ): genre is string =>
                Boolean(genre),
            ),
        ),
      ).sort(
        (
          firstGenre,
          secondGenre,
        ) =>
          firstGenre.localeCompare(
            secondGenre,
          ),
      );
    }, [playlistTracks]);

  const visibleTracks =
    useMemo(() => {
      const normalizedSearch =
        searchTerm
          .trim()
          .toLowerCase();

      const filteredTracks =
        playlistOrderedTracks.filter(
          (track) => {
            const matchesSearch =
              normalizedSearch
                .length === 0 ||
              track.title
                .toLowerCase()
                .includes(
                  normalizedSearch,
                ) ||
              track.artist
                .toLowerCase()
                .includes(
                  normalizedSearch,
                ) ||
              track.album
                ?.toLowerCase()
                .includes(
                  normalizedSearch,
                ) ||
              track.genre
                ?.toLowerCase()
                .includes(
                  normalizedSearch,
                ) ||
              track.country
                ?.toLowerCase()
                .includes(
                  normalizedSearch,
                ) ||
              track.folder
                ?.toLowerCase()
                .includes(
                  normalizedSearch,
                ) ||
              track.comments
                ?.toLowerCase()
                .includes(
                  normalizedSearch,
                ) ||
              track.keywords.some(
                (keyword) =>
                  keyword
                    .toLowerCase()
                    .includes(
                      normalizedSearch,
                    ),
              );

            const matchesGenre =
              genreFilter ===
                "all" ||
              track.genre ===
                genreFilter;

            const matchesAdvancedFilters =
              trackMatchesFilters(
                track,
                advancedFilters,
              );


            // Search overrides all page-level filters, without resetting them.
            if (normalizedSearch.length > 0) return Boolean(matchesSearch);
            // Keep a confirmed result visible even if BPM/genre filters exclude it.
            if (track.id === focusTrackId) return true;
            return matchesGenre && matchesAdvancedFilters;
          },
        );

      if (
        sortField === null ||
        sortDirection === null
      ) {
        return filteredTracks;
      }

      return sortTracks(
        filteredTracks,
        sortField,
        sortDirection,
      );
    }, [
      advancedFilters,
      focusTrackId,
      genreFilter,
      playlistOrderedTracks,
      searchTerm,
      sortDirection,
      sortField,
    ]);

  function removeTrackIdsFromCurrentPlaylist(
    trackIdsToRemove: string[],
  ) {
    if (!playlistId) {
      return;
    }

    const removeIdSet =
      new Set(
        trackIdsToRemove,
      );

    setPlaylists(
      (currentPlaylists) =>
        currentPlaylists.map(
          (currentPlaylist) =>
            currentPlaylist.id ===
            playlistId
              ? {
                  ...currentPlaylist,

                  trackIds:
                    currentPlaylist.trackIds.filter(
                      (trackId) =>
                        !removeIdSet.has(
                          trackId,
                        ),
                    ),

                  updatedAt:
                    "Today",
                }
              : currentPlaylist,
        ),
    );
  }

  function handleApplySyncedOrder(
    orderedTracks: Track[],
  ) {
    if (
      !playlistId
    ) {
      return;
    }

    /*
     * A future Spotify resolver may return tracks not already in the
     * global React catalog. Merge those tracks before setting trackIds.
     */
    setTracks(
      (currentTracks) => {
        const existingIds =
          new Set(
            currentTracks.map(
              (track) =>
                track.id,
            ),
          );

        const additions =
          orderedTracks.filter(
            (track) =>
              !existingIds.has(
                track.id,
              ),
          );

        if (
          additions.length ===
          0
        ) {
          return currentTracks;
        }

        return [
          ...currentTracks,
          ...additions,
        ];
      },
    );

    const orderedTrackIds =
      Array.from(
        new Set(
          orderedTracks.map(
            (track) =>
              track.id,
          ),
        ),
      );

    setPlaylists(
      (currentPlaylists) =>
        currentPlaylists.map(
          (currentPlaylist) =>
            currentPlaylist.id ===
            playlistId
              ? {
                  ...currentPlaylist,

                  trackIds:
                    orderedTrackIds,

                  updatedAt:
                    "Synced",
                }
              : currentPlaylist,
        ),
    );

    /*
     * Party/Pull order must immediately become the visible Play Order.
     * Any active table sort would otherwise hide the newly generated order.
     */
    setSortField(
      null,
    );

    setSortDirection(
      null,
    );

    setSelectedTrackIds(
      [],
    );

    setLastSelectedTrackId(
      null,
    );

    setDetailsTrackId(
      null,
    );

    setMatchTrackId(
      null,
    );
  }

  function handleDeleteSelected() {
    if (
      selectedTrackIds.length ===
      0
    ) {
      return;
    }

    const selectedCount =
      selectedTrackIds.length;

    const shouldDelete =
      window.confirm(
        `Remove ${selectedCount} ${
          selectedCount === 1
            ? "track"
            : "tracks"
        } from this playlist?`,
      );

    if (!shouldDelete) {
      return;
    }

    removeTrackIdsFromCurrentPlaylist(
      selectedTrackIds,
    );

    if (
      detailsTrackId &&
      selectedTrackIdSet.has(
        detailsTrackId,
      )
    ) {
      setDetailsTrackId(null);
    }

    if (
      matchTrackId &&
      selectedTrackIdSet.has(
        matchTrackId,
      )
    ) {
      setMatchTrackId(null);
    }

    setSelectedTrackIds([]);
    setLastSelectedTrackId(
      null,
    );
    setContextMenu(null);
  }

  function handleTransferTracks(
    destinationPlaylistId: string,
  ) {
    if (
      !playlistId ||
      !transferMode ||
      selectedTrackIds.length ===
        0
    ) {
      return;
    }

    const transferredTrackIds = [
      ...selectedTrackIds,
    ];

    setPlaylists(
      (currentPlaylists) =>
        currentPlaylists.map(
          (currentPlaylist) => {
            if (
              currentPlaylist.id ===
              destinationPlaylistId
            ) {
              return {
                ...currentPlaylist,

                trackIds:
                  Array.from(
                    new Set([
                      ...currentPlaylist.trackIds,
                      ...transferredTrackIds,
                    ]),
                  ),

                updatedAt:
                  "Today",
              };
            }

            if (
              transferMode ===
                "move" &&
              currentPlaylist.id ===
                playlistId
            ) {
              const transferredIdSet =
                new Set(
                  transferredTrackIds,
                );

              return {
                ...currentPlaylist,

                trackIds:
                  currentPlaylist.trackIds.filter(
                    (trackId) =>
                      !transferredIdSet.has(
                        trackId,
                      ),
                  ),

                updatedAt:
                  "Today",
              };
            }

            return currentPlaylist;
          },
        ),
    );

    const destinationPlaylist =
      playlists.find(
        (currentPlaylist) =>
          currentPlaylist.id ===
          destinationPlaylistId,
      );

    window.alert(
      `${
        transferredTrackIds.length
      } ${
        transferredTrackIds.length ===
        1
          ? "track"
          : "tracks"
      } ${
        transferMode === "copy"
          ? "copied"
          : "moved"
      } to "${
        destinationPlaylist?.name ??
        "playlist"
      }".`,
    );

    setTransferMode(null);

    if (
      transferMode === "move"
    ) {
      setSelectedTrackIds([]);
      setLastSelectedTrackId(
        null,
      );
      setDetailsTrackId(null);
      setMatchTrackId(null);
    }
  }

  function handleSort(
    field: TrackSortField,
  ) {
    if (
      field !== sortField ||
      sortField === null ||
      sortDirection === null
    ) {
      setSortField(
        field,
      );

      setSortDirection(
        field ===
          "spotifyPopularity"
          ? "desc"
          : "asc",
      );

      return;
    }

    if (
      sortDirection ===
      "asc"
    ) {
      setSortDirection(
        "desc",
      );

      return;
    }

    // Third state: no sorting, restore canonical playlist.trackIds order.
    setSortField(
      null,
    );

    setSortDirection(
      null,
    );
  }

  function handleResetPlayOrder() {
    setSortField(
      null,
    );

    setSortDirection(
      null,
    );
  }

  function handleTrackDoubleClick(
    event: MouseEvent<HTMLTableRowElement>,
    trackId: string,
  ) {
    const clickedElement =
      event.target as HTMLElement;

    if (
      clickedElement.closest(
        "input, button, a, select, textarea",
      )
    ) {
      return;
    }
    const isRangeSelection =
      event.shiftKey;

    const isToggleSelection =
      event.ctrlKey ||
      event.metaKey;

    if (
      isRangeSelection &&
      lastSelectedTrackId
    ) {
      const lastIndex =
        visibleTracks.findIndex(
          (track) =>
            track.id ===
            lastSelectedTrackId,
        );

      const currentIndex =
        visibleTracks.findIndex(
          (track) =>
            track.id ===
            trackId,
        );

      if (
        lastIndex !== -1 &&
        currentIndex !== -1
      ) {
        const startIndex =
          Math.min(
            lastIndex,
            currentIndex,
          );

        const endIndex =
          Math.max(
            lastIndex,
            currentIndex,
          );

        const rangeIds =
          visibleTracks
            .slice(
              startIndex,
              endIndex + 1,
            )
            .map(
              (track) =>
                track.id,
            );

        setSelectedTrackIds(
          (currentIds) =>
            isToggleSelection
              ? Array.from(
                  new Set([
                    ...currentIds,
                    ...rangeIds,
                  ]),
                )
              : rangeIds,
        );

        setLastSelectedTrackId(
          trackId,
        );

        return;
      }
    }

    if (isToggleSelection) {
      setSelectedTrackIds(
        (currentIds) =>
          currentIds.includes(
            trackId,
          )
            ? currentIds.filter(
                (id) =>
                  id !== trackId,
              )
            : [
                ...currentIds,
                trackId,
              ],
      );

      setLastSelectedTrackId(
        trackId,
      );

      return;
    }

    setSelectedTrackIds([
      trackId,
    ]);

    setLastSelectedTrackId(
      trackId,
    );
  }

  function handleToggleTrackSelection(
    trackId: string,
    checked: boolean,
  ) {
    setSelectedTrackIds(
      (currentIds) => {
        if (checked) {
          return currentIds.includes(
            trackId,
          )
            ? currentIds
            : [
                ...currentIds,
                trackId,
              ];
        }

        return currentIds.filter(
          (id) =>
            id !== trackId,
        );
      },
    );

    setLastSelectedTrackId(
      trackId,
    );
  }

  function handleToggleAllVisible(
    checked: boolean,
  ) {
    const visibleTrackIds =
      visibleTracks.map(
        (track) =>
          track.id,
      );

    setSelectedTrackIds(
      (currentIds) => {
        if (checked) {
          return Array.from(
            new Set([
              ...currentIds,
              ...visibleTrackIds,
            ]),
          );
        }

        const visibleTrackIdSet =
          new Set(
            visibleTrackIds,
          );

        return currentIds.filter(
          (id) =>
            !visibleTrackIdSet.has(
              id,
            ),
        );
      },
    );

    if (
      checked &&
      visibleTrackIds.length > 0
    ) {
      setLastSelectedTrackId(
        visibleTrackIds[
          visibleTrackIds.length -
            1
        ],
      );
    }
  }

  function handleClearSelection() {
    setSelectedTrackIds([]);
    setLastSelectedTrackId(
      null,
    );
  }

  function handleToggleColumn(
    columnId: TrackColumnId,
  ) {
    if (
      LOCKED_TRACK_COLUMNS.includes(
        columnId,
      )
    ) {
      return;
    }

    setVisibleColumns(
      (currentColumns) => {
        const isVisible =
          currentColumns.includes(
            columnId,
          );

        const updatedColumns =
          isVisible
            ? currentColumns.filter(
                (
                  currentColumn,
                ) =>
                  currentColumn !==
                  columnId,
              )
            : [
                ...currentColumns,
                columnId,
              ];

        return TRACK_COLUMNS
          .filter(
            (column) =>
              updatedColumns.includes(
                column.id,
              ),
          )
          .map(
            (column) =>
              column.id,
          );
      },
    );
  }

  function handleResetColumns() {
    setVisibleColumns([
      ...DEFAULT_VISIBLE_TRACK_COLUMNS,
    ]);
  }

  function handleClearAdvancedFilters() {
    setAdvancedFilters({
      ...EMPTY_TRACK_FILTERS,
    });
  }

  function handleOpenContextMenu(
    event: MouseEvent<HTMLTableRowElement>,
    track: Track,
  ) {
    event.preventDefault();
    event.stopPropagation();

    const menuWidth = 220;
    const menuHeight = 190;

    const adjustedX =
      Math.min(
        event.clientX,
        window.innerWidth -
          menuWidth -
          12,
      );

    const adjustedY =
      Math.min(
        event.clientY,
        window.innerHeight -
          menuHeight -
          12,
      );

    if (
      !selectedTrackIds.includes(
        track.id,
      )
    ) {
      setSelectedTrackIds([
        track.id,
      ]);

      setLastSelectedTrackId(
        track.id,
      );
    }

    setContextMenu({
      track,

      x: Math.max(
        adjustedX,
        12,
      ),

      y: Math.max(
        adjustedY,
        12,
      ),
    });
  }
  function handleAddTrackToCurrentSet(
    trackId: string,
  ) {
    setCurrentSet(
      (currentValue) => {
        if (
          currentValue.items.some(
            (item) =>
              item.trackId ===
              trackId,
          )
        ) {
          return currentValue;
        }

        return {
          ...currentValue,
          items: [
            ...currentValue.items,
            createCurrentSetItem(
              trackId,
            ),
          ],
          updatedAt:
            new Date().toISOString(),
        };
      },
    );
  }

  function handleRemoveTrackFromCurrentSet(
    trackId: string,
  ) {
    setCurrentSet(
      (currentValue) => ({
        ...currentValue,
        items:
          currentValue.items.filter(
            (item) =>
              item.trackId !==
              trackId,
          ),
        updatedAt:
          new Date().toISOString(),
      }),
    );
  }

  function handleClearCurrentSet() {
    const shouldClear =
      window.confirm(
        "Clear every track from the current set?",
      );

    if (!shouldClear) {
      return;
    }

    setCurrentSet(
      (currentValue) => ({
        ...currentValue,
        items: [],
        updatedAt:
          new Date().toISOString(),
      }),
    );
  }

  function handleReorderCurrentSet(
    sourceIndex: number,
    targetIndex: number,
  ) {
    setCurrentSet(
      (currentValue) => {
        if (
          sourceIndex < 0 ||
          targetIndex < 0 ||
          sourceIndex >=
            currentValue.items
              .length ||
          targetIndex >=
            currentValue.items
              .length
        ) {
          return currentValue;
        }

        const nextItems = [
          ...currentValue.items,
        ];

        const [movedItem] =
          nextItems.splice(
            sourceIndex,
            1,
          );

        nextItems.splice(
          targetIndex,
          0,
          movedItem,
        );

        return {
          ...currentValue,
          items: nextItems,
          updatedAt:
            new Date().toISOString(),
        };
      },
    );
  }

  function handleChangePlannedSeconds(
    trackId: string,
    plannedPlaySeconds: number,
  ) {
    if (
      !Number.isFinite(
        plannedPlaySeconds,
      )
    ) {
      return;
    }

    setCurrentSet(
      (currentValue) => ({
        ...currentValue,
        items:
          currentValue.items.map(
            (item) =>
              item.trackId ===
              trackId
                ? {
                    ...item,
                    plannedPlaySeconds:
                      Math.min(
                        600,
                        Math.max(
                          10,
                          Math.round(
                            plannedPlaySeconds,
                          ),
                        ),
                      ),
                  }
                : item,
          ),
        updatedAt:
          new Date().toISOString(),
      }),
    );
  }

  function handleApplyGeneratedSetlist(
    generatedTracks: Track[],
    mode: SetlistInsertMode,
    plannedPlaySeconds = 60,
    generatedEventPlan?: SetlistEventPlan,
  ) {
    const safePlannedPlaySeconds =
      Math.max(
        10,
        Math.min(
          600,
          Math.round(
            plannedPlaySeconds,
          ),
        ),
      );

    const generatedItems =
      generatedTracks.map(
        (generatedTrack) =>
          createCurrentSetItem(
            generatedTrack.id,
            safePlannedPlaySeconds,
          ),
      );

    setCurrentSet(
      (currentValue) => {
        if (
          mode === "replace"
        ) {
          return {
            ...currentValue,
            items:
              generatedItems,
            updatedAt:
              new Date().toISOString(),
          };
        }

        const existingTrackIds =
          new Set(
            currentValue.items.map(
              (item) =>
                item.trackId,
            ),
          );

        const uniqueGeneratedItems =
          generatedItems.filter(
            (item) =>
              !existingTrackIds.has(
                item.trackId,
              ),
          );

        return {
          ...currentValue,
          items: [
            ...currentValue.items,
            ...uniqueGeneratedItems,
          ],
          updatedAt:
            new Date().toISOString(),
        };
      },
    );

    if (
      generatedEventPlan
    ) {
      /*
       * A Journey plan maps cleanly when replacing the Current Set.
       * For append mode we still store the latest plan as a reference,
       * but the audit may naturally report lower compliance for the
       * pre-existing tracks.
       */
      setEventPlan(
        generatedEventPlan,
      );
    }

    setIsSetlistGeneratorOpen(
      false,
    );

    setDetailsTrackId(null);
    setMatchTrackId(null);
    setIsCurrentSetOpen(true);
  }
  function createPlaylistId(
    name: string,
  ): string {
    const slug =
      name
        .trim()
        .toLowerCase()
        .replace(
          /[^a-z0-9]+/g,
          "-",
        )
        .replace(
          /^-+|-+$/g,
          "",
        );

    return `${
      slug ||
      "dj-set"
    }-${Date.now()}`;
  }

  function handleOpenSaveCurrentSet() {
    if (
      currentSet.items.length ===
      0
    ) {
      return;
    }

    setContextMenu(null);
    setDetailsTrackId(null);
    setMatchTrackId(null);
    setIsSetlistGeneratorOpen(false);

    setIsSetAnalysisOpen(false);

    setIsSaveCurrentSetOpen(
      true,
    );
  }

  function handleSaveCurrentSetAsPlaylist(
    name: string,
    description: string,
    category: string,
  ) {
    if (
      currentSet.items.length ===
      0
    ) {
      return;
    }

    const newPlaylist: Playlist = {
      id:
        createPlaylistId(
          name,
        ),

      name,
      description,
      category,

      trackIds:
        currentSet.items.map(
          (item) =>
            item.trackId,
        ),

      updatedAt: "Today",
    };

    setPlaylists(
      (currentPlaylists) => [
        newPlaylist,
        ...currentPlaylists,
      ],
    );

    setIsSaveCurrentSetOpen(
      false,
    );

    window.alert(
      `"${name}" saved with ${newPlaylist.trackIds.length} ${
        newPlaylist.trackIds.length ===
        1
          ? "track"
          : "tracks"
      }.`,
    );
  }

  function handleOpenSetAnalysis() {
    setDetailsTrackId(null);
    setMatchTrackId(null);
    setIsSetlistGeneratorOpen(false);
    setIsCurrentSetOpen(false);
    setIsSetAnalysisOpen(true);
  }

  function handleReplaceCurrentSetTrack(
    currentTrackId: string,
    replacementTrackId: string,
  ) {
    setCurrentSet(
      (currentValue) => {
        if (
          currentValue.items.some(
            (item) =>
              item.trackId ===
              replacementTrackId,
          )
        ) {
          return currentValue;
        }

        return {
          ...currentValue,

          items:
            currentValue.items.map(
              (item) =>
                item.trackId ===
                currentTrackId
                  ? {
                      ...item,
                      trackId:
                        replacementTrackId,
                    }
                  : item,
            ),

          updatedAt:
            new Date().toISOString(),
        };
      },
    );
  }

  function handleOpenInsertTrack(
    insertIndex: number,
  ) {
    setContextMenu(null);
    setSetEditorRequest({
      mode: "insert",
      insertIndex,
    });
  }

  function handleOpenReplaceTrack(
    replaceIndex: number,
  ) {
    setContextMenu(null);
    setSetEditorRequest({
      mode: "replace",
      insertIndex:
        replaceIndex,
    });
  }

  function handleApplySetEditorTrack(
    trackId: string,
  ) {
    if (
      !setEditorRequest
    ) {
      return;
    }

    setCurrentSet(
      (currentValue) => {
        if (
          currentValue.items.some(
            (item) =>
              item.trackId ===
              trackId,
          )
        ) {
          return currentValue;
        }

        const nextItems = [
          ...currentValue.items,
        ];

        if (
          setEditorRequest.mode ===
          "insert"
        ) {
          const safeIndex =
            Math.max(
              0,
              Math.min(
                setEditorRequest.insertIndex,
                nextItems.length,
              ),
            );

          nextItems.splice(
            safeIndex,
            0,
            createCurrentSetItem(
              trackId,
            ),
          );
        } else {
          const replaceIndex =
            setEditorRequest.insertIndex;

          if (
            replaceIndex < 0 ||
            replaceIndex >=
              nextItems.length
          ) {
            return currentValue;
          }

          nextItems[
            replaceIndex
          ] = {
            ...nextItems[
              replaceIndex
            ],
            trackId,
          };
        }

        return {
          ...currentValue,
          items:
            nextItems,
          updatedAt:
            new Date().toISOString(),
        };
      },
    );

    setSetEditorRequest(null);
  }
  function handleRepairInsertBridge(
    afterTrackId: string,
    bridgeTrackId: string,
  ) {
    setPlaylists(
      (currentPlaylists) =>
        currentPlaylists.map(
          (currentPlaylist) => {
            if (
              currentPlaylist.id !==
              playlistId
            ) {
              return currentPlaylist;
            }

            if (
              currentPlaylist.trackIds.includes(
                bridgeTrackId,
              )
            ) {
              return currentPlaylist;
            }

            const sourceIndex =
              currentPlaylist.trackIds.indexOf(
                afterTrackId,
              );

            if (
              sourceIndex < 0
            ) {
              return currentPlaylist;
            }

            const trackIds = [
              ...currentPlaylist.trackIds,
            ];

            trackIds.splice(
              sourceIndex + 1,
              0,
              bridgeTrackId,
            );

            return {
              ...currentPlaylist,
              trackIds,
              updatedAt:
                "Today",
            };
          },
        ),
    );
  }

  function handleRepairReplaceTrack(
    trackId: string,
    replacementTrackId: string,
  ) {
    setPlaylists(
      (currentPlaylists) =>
        currentPlaylists.map(
          (currentPlaylist) => {
            if (
              currentPlaylist.id !==
              playlistId
            ) {
              return currentPlaylist;
            }

            if (
              currentPlaylist.trackIds.includes(
                replacementTrackId,
              )
            ) {
              return currentPlaylist;
            }

            return {
              ...currentPlaylist,

              trackIds:
                currentPlaylist.trackIds.map(
                  (currentTrackId) =>
                    currentTrackId ===
                    trackId
                      ? replacementTrackId
                      : currentTrackId,
                ),

              updatedAt:
                "Today",
            };
          },
        ),
    );
  }

  function handleRepairApplyOrder(
    trackIds: string[],
  ) {
    setPlaylists(
      (currentPlaylists) =>
        currentPlaylists.map(
          (currentPlaylist) =>
            currentPlaylist.id ===
            playlistId
              ? {
                  ...currentPlaylist,
                  trackIds,
                  updatedAt:
                    "Today",
                }
              : currentPlaylist,
        ),
    );

    setSelectedTrackIds([]);
    setLastSelectedTrackId(
      null,
    );
  }
  function handleSetCurrentSetReference(
    trackId: string,
  ) {
    setIsCurrentSetOpen(false);
    setDetailsTrackId(null);
    setMatchTrackId(
      trackId,
    );
  }

  function handleOpenMatchPanel() {
    if (
      selectedTrackIds.length !==
      1
    ) {
      return;
    }

    setDetailsTrackId(null);
    setIsCurrentSetOpen(false);
    setIsSetlistGeneratorOpen(false);
    setIsSetAnalysisOpen(false);
    setMatchTrackId(
      selectedTrackIds[0],
    );
    setContextMenu(null);
  }

  function handleOpenTrackDetails(
    trackId: string,
  ) {
    setMatchTrackId(null);
    setIsCurrentSetOpen(false);
    setIsSetlistGeneratorOpen(false);
    setIsSetAnalysisOpen(false);

    setDetailsTrackId(
      trackId,
    );
  }

  function handleEditSelectedTrack() {
    if (
      selectedTrackIds.length !==
      1
    ) {
      return;
    }

    handleOpenTrackDetails(
      selectedTrackIds[0],
    );
  }

  function handleOpenSelectedSpotify() {
    if (
      selectedTrackIds.length !==
      1
    ) {
      return;
    }

    const trackId =
      selectedTrackIds[0];

    const selectedTrack =
      tracks.find(
        (track) =>
          track.id === trackId,
      );

    if (!selectedTrack) {
      return;
    }

    /*
     * If EXTRA was already hydrated, open Spotify immediately.
     */
    if (selectedTrack.spotifyUrl) {
      window.open(
        selectedTrack.spotifyUrl,
        "_blank",
        "noopener,noreferrer",
      );

      return;
    }

    /*
     * Open a blank tab synchronously so browsers do not block the
     * eventual navigation after lazy EXTRA loading finishes.
     */
    const pendingWindow =
      window.open(
        "",
        "_blank",
      );

    spotifyWindowRef.current =
      pendingWindow;

    if (pendingWindow) {
      try {
        pendingWindow.document.title =
          `Opening ${selectedTrack.title} in Spotify...`;

        pendingWindow.document.body.innerHTML =
          "<p style='font-family:system-ui;padding:24px'>Loading Spotify track…</p>";
      } catch {
        // Cross-window document access can fail in hardened browsers.
      }
    }

    setSpotifyTrackId(
      trackId,
    );
  }


  function handleSaveTrack(
    trackId: string,
    changes: Partial<Track>,
  ) {
    setTracks(
      (currentTracks) =>
        currentTracks.map(
          (track) =>
            track.id === trackId
              ? {
                  ...track,
                  ...changes,

                  keywords:
                    changes.keywords
                      ? [
                          ...changes.keywords,
                        ]
                      : track.keywords,

                  artistDetails:
                    changes.artistDetails ===
                    undefined
                      ? track.artistDetails
                      : changes.artistDetails,
                }
              : track,
        ),
    );
  }

  function handleRemoveTrack(
    trackId: string,
  ) {
    const shouldRemove =
      window.confirm(
        "Remove this track from the playlist?",
      );

    if (!shouldRemove) {
      return;
    }

    removeTrackIdsFromCurrentPlaylist([
      trackId,
    ]);

    setSelectedTrackIds(
      (currentIds) =>
        currentIds.filter(
          (id) =>
            id !== trackId,
        ),
    );

    if (
      lastSelectedTrackId ===
      trackId
    ) {
      setLastSelectedTrackId(
        null,
      );
    }

    if (
      detailsTrackId ===
      trackId
    ) {
      setDetailsTrackId(null);
    }

    if (
      matchTrackId ===
      trackId
    ) {
      setMatchTrackId(null);
    }

    setContextMenu(null);
  }

  if (!playlist) {
    return (
      <section className="page">
        <h1>
          Playlist not found
        </h1>

        <Link
          className="back-link"
          to="/playlists"
        >
          Return to playlists
        </Link>
      </section>
    );
  }

  return (
    <>
      <section
        className={`page playlist-detail-page ${
          selectedDetailsTrack ||
          selectedMatchTrack ||
          isCurrentSetOpen ||
          isSetJourneyOpen
            ? "playlist-detail-page--panel-open"
            : ""
        }`}
      >
        <Link
          className="back-link"
          to="/playlists"
        >
          <ArrowLeft size={16} />
          Back to playlists
        </Link>

        <header className="page-header playlist-detail-page__header">
          <div>
            <p className="page-eyebrow">
              {playlist.category}
            </p>

            <h1>
              {playlist.name}
            </h1>

            <p className="page-description">
              {playlist.description}
            </p>
          </div>

          <div className="playlist-detail-page__summary">
            <strong>
              {visibleTracks.length}
            </strong>

            <span>
              visible{" "}
              {visibleTracks.length ===
              1
                ? "track"
                : "tracks"}
            </span>
          </div>
        </header>

        {category && (
          <nav className="playlist-category__links" aria-label="Subplaylists">
            {category.playlists.map((member) => (
              <Link key={member.id} to={"/playlists/" + encodeURIComponent(member.id)}>{member.name}</Link>
            ))}
          </nav>
        )}

        <div className="flamingo-live-session" aria-label="DJ live session controls"
          style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
          <button type="button" onClick={() => setLiveSessionOpen((open) => !open)}>
            {liveSessionOpen ? "Hide Live Session" : "Open Live Session"}
          </button>
          <span>P: {played.playedIds.length} marked · {played.active ? "Recording" : "Mark only"}</span>
          {liveSessionOpen && (
            <>
              <span>{played.entries.length} recorded</span>
              <button type="button" onClick={() => {
                if (played.entries.length && !window.confirm("Start a new session? Previous recorded entries will be cleared; P marks remain.")) return;
                played.startSession(); setLiveMessage("New Live Session recording started.");
              }}>Start New Session</button>
              <button type="button" onClick={played.toggleActive}>{played.active ? "Pause Recording" : "Resume Recording"}</button>
              <button type="button" disabled={!played.active} onClick={handleLogAgain}>Log Again</button>
              <button type="button" onClick={handleSaveLivePlaylist}>Save Live Playlist</button>
              <button type="button" onClick={() => { void handleSavePlayedExcel(); }}>Save Session · Excel</button>
              <button type="button" onClick={() => {
                if (window.confirm("Clear all P marks AND the session log?")) played.reset();
              }}>Reset Played</button>
            </>
          )}
          {liveMessage && <small role="status">{liveMessage}</small>}
        </div>
        <div className="tracks-toolbar">
          <div className="tracks-toolbar__search">
            <Search size={17} />

            <input
              ref={searchInputRef}
              type="search"
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  setSearchTerm("");
                  event.currentTarget.blur();
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  const chosen = visibleTracks.find((track) => track.id === focusTrackId) ?? visibleTracks[0];
                  if (chosen) chooseTrackFromSearch(chosen.id);
                } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  if (!visibleTracks.length) return;
                  const index = visibleTracks.findIndex((track) => track.id === focusTrackId);
                  const next = index < 0 ? 0 : Math.max(0, Math.min(visibleTracks.length - 1, index + (event.key === "ArrowDown" ? 1 : -1)));
                  setFocusTrackId(visibleTracks[next].id);
                }
              }}
              placeholder="Search title, artist, album, genre, country or keyword..."
              aria-label="Search tracks"
              value={searchTerm}
              onChange={(event) => {
                setFocusTrackId(null);
                setSearchTerm(event.target.value);
              }}
            />
          </div>

          <div className="tracks-toolbar__actions">
            <label className="tracks-toolbar__select">
              <Filter size={16} />

              <select
                value={genreFilter}
                onChange={(event) =>
                  setGenreFilter(
                    event.target.value,
                  )
                }
                aria-label="Filter tracks by genre"
              >
                <option value="all">
                  All genres
                </option>

                {availableGenres.map(
                  (genre) => (
                    <option
                      key={genre}
                      value={genre}
                    >
                      {genre}
                    </option>
                  ),
                )}
              </select>
            </label>


            <button
              className="tracks-toolbar__match-button"
              type="button"
              disabled={
                selectedTrackIds.length !==
                1
              }
              title={
                selectedTrackIds.length ===
                1
                  ? "Find compatible tracks"
                  : "Select exactly one track to use Match"
              }
              onClick={
                handleOpenMatchPanel
              }
            >
              <Sparkles size={16} />
              MATCH
            </button>

            <TrackFiltersPanel
              tracks={
                playlistTracks
              }
              filters={
                advancedFilters
              }
              onChange={
                setAdvancedFilters
              }
              onClear={
                handleClearAdvancedFilters
              }
            />

            <ColumnManager
              visibleColumns={
                visibleColumns
              }
              onToggleColumn={
                handleToggleColumn
              }
              onReset={
                handleResetColumns
              }
            />
          </div>
        </div>

        <div style={{ margin: "12px 0" }}>
          <button type="button" onClick={() => setSpotifyPanelOpen((open) => !open)}>
            {spotifyPanelOpen ? "Hide Spotify / Party Flow" : "Open Spotify / Party Flow"}
          </button>
        </div>
        {spotifyPanelOpen && (
          <Suspense fallback={<p>Loading Spotify / Party Flow...</p>}>
        <SpotifyPlaylistSyncPanel
          playlistId={
            playlist.id
          }
          playlistName={
            playlist.name
          }
          initialSpotifyPlaylistId={
            legacySpotifyLink.spotifyPlaylistId
          }
          initialSpotifyPlaylistName={
            legacySpotifyLink.spotifyPlaylistName
          }
          playlistTracks={
            playlistOrderedTracks
          }
          allTracks={
            tracks
          }
          onApplyOrderedTracks={
            handleApplySyncedOrder
          }
        />

          </Suspense>
        )}

        <BulkActionsBar
          selectedCount={
            selectedTrackIds.length
          }
          selectedIsPlayed={selectedTrackIds.length === 1 && played.playedIds.includes(selectedTrackIds[0])}
          onTogglePlayedSelected={() => {
            if (selectedTrackIds.length !== 1) return;
            // Resolve by SongID from the original playlist, never by filtered index.
            const selected = playlistOrderedTracks.find((track) => track.id === selectedTrackIds[0]);
            if (selected) togglePlayedForTrack(selected);
          }}
          onMatchSelected={
            handleOpenMatchPanel
          }
          onEditSelected={
            handleEditSelectedTrack
          }
          onMoveSelected={() =>
            setTransferMode(
              "move",
            )
          }
          onAddSelected={() =>
            setTransferMode(
              "copy",
            )
          }
          onOpenSpotifySelected={
            handleOpenSelectedSpotify
          }
          onDeleteSelected={
            handleDeleteSelected
          }
          onClearSelection={
            handleClearSelection
          }
        />

        <TracksTable
          tracks={visibleTracks}
          virtualizeRows={Boolean(category)}
          suspendHarmonicFilter={Boolean(searchTerm.trim())}
          requestedActiveTrackId={focusTrackId}
          onChooseSearchResult={searchTerm.trim() ? chooseTrackFromSearch : undefined}
          playedTrackIds={played.playedIds}
          onTogglePlayed={togglePlayedForTrack}
          onActiveTrackChange={setActiveLiveTrackId}
          onQuickMatch={(trackId) => { setDetailsTrackId(null); setMatchTrackId(trackId); }}
          visibleColumns={
            visibleColumns
          }
          selectedTrackIds={
            selectedTrackIds
          }
          sortField={sortField}
          sortDirection={
            sortDirection
          }
          onTrackDoubleClick={
            handleTrackDoubleClick
          }
          onToggleTrackSelection={
            handleToggleTrackSelection
          }
          onToggleAllVisible={
            handleToggleAllVisible
          }
          onOpenTrackDetails={
            handleOpenTrackDetails
          }
          onSort={handleSort}
          showPlayOrderReset={
            isGeneratedPlaylist
          }
          onResetPlayOrder={
            handleResetPlayOrder
          }
          onOpenContextMenu={
            handleOpenContextMenu
          }
        />
      </section>

      <TrackDetailsPanel
        track={
          selectedDetailsTrack
        }
        onClose={() =>
          setDetailsTrackId(
            null,
          )
        }
        onSave={
          handleSaveTrack
        }
      />

      <MatchSongsPanel
        selectedTrackIds={selectedTrackIds}
        playedTrackIds={played.playedIds}
        track={
          selectedMatchTrack
        }
        tracks={
          playlistTracks
        }
        onClose={() =>
          setMatchTrackId(
            null,
          )
        }
        onOpenTrackDetails={
          handleOpenTrackDetails
        }
        onAddToSet={
          handleAddTrackToCurrentSet
        }
        onChooseTrack={(trackId) => {
          setMatchTrackId(null);
          confirmTrackNavigation(trackId);
        }}
        currentSetTrackIds={
          currentSet.items.map(
            (item) =>
              item.trackId,
          )
        }
      />

      <SetlistGeneratorModal
        isOpen={
          isSetlistGeneratorOpen
        }
        tracks={
          playlistTracks
        }
        selectedTrack={
          selectedTrackIds.length ===
          1
            ? playlistTracks.find(
                (track) =>
                  track.id ===
                  selectedTrackIds[0],
              ) ?? null
            : null
        }
        onClose={() =>
          setIsSetlistGeneratorOpen(
            false,
          )
        }
        onApply={
          handleApplyGeneratedSetlist
        }
      />

      <CurrentSetPanel
        isOpen={
          isCurrentSetOpen
        }
        currentSet={
          currentSet
        }
        tracks={tracks}
        onClose={() =>
          setIsCurrentSetOpen(
            false,
          )
        }
        onAnalyzeSet={
          handleOpenSetAnalysis
        }
        onSaveAsPlaylist={
          handleOpenSaveCurrentSet
        }
        onInsertTrack={
          handleOpenInsertTrack
        }
        onReplaceTrack={
          handleOpenReplaceTrack
        }
        onRemoveTrack={
          handleRemoveTrackFromCurrentSet
        }
        onClear={
          handleClearCurrentSet
        }
        onReorder={
          handleReorderCurrentSet
        }
        onSetReference={
          handleSetCurrentSetReference
        }
        onChangePlannedSeconds={
          handleChangePlannedSeconds
        }
      />

      <SetTrackPickerModal
        isOpen={
          setEditorRequest !==
          null
        }
        mode={
          setEditorRequest
            ?.mode ??
          "insert"
        }
        previousTrack={
          setEditorRequest
            ? currentSetTracks[
                setEditorRequest.mode ===
                "insert"
                  ? setEditorRequest.insertIndex -
                    1
                  : setEditorRequest.insertIndex -
                    1
              ] ?? null
            : null
        }
        nextTrack={
          setEditorRequest
            ? currentSetTracks[
                setEditorRequest.mode ===
                "insert"
                  ? setEditorRequest.insertIndex
                  : setEditorRequest.insertIndex +
                    1
              ] ?? null
            : null
        }
        candidateTracks={
          playlistTracks
        }
        excludedTrackIds={
          currentSet.items
            .filter(
              (
                _,
                index,
              ) =>
                !(
                  setEditorRequest
                    ?.mode ===
                    "replace" &&
                  index ===
                    setEditorRequest.insertIndex
                ),
            )
            .map(
              (item) =>
                item.trackId,
            )
        }
        onClose={() =>
          setSetEditorRequest(
            null,
          )
        }
        onSelect={
          handleApplySetEditorTrack
        }
      />

      <SetJourneyPanel
        isOpen={
          isSetJourneyOpen
        }
        currentSet={
          currentSet
        }
        tracks={
          tracks
        }
        eventPlan={
          eventPlan
        }
        onClose={() =>
          setIsSetJourneyOpen(
            false,
          )
        }
      />

      {isPlaylistRepairOpen && (
        <Suspense fallback={<p role="status">Loading Playlist Repair...</p>}>
          <PlaylistRepairPanel
        isOpen={
          isPlaylistRepairOpen
        }
        playlistName={
          playlist.name
        }
        playlistTracks={
          playlistOrderedTracks
        }
        allTracks={
          tracks
        }
        onClose={() =>
          setIsPlaylistRepairOpen(
            false,
          )
        }
        onInsertBridge={
          handleRepairInsertBridge
        }
        onReplaceTrack={
          handleRepairReplaceTrack
        }
        onApplyOrder={
          handleRepairApplyOrder
        }
      />

        </Suspense>
      )}

      <SetAnalysisPanel
        isOpen={
          isSetAnalysisOpen
        }
        setTracks={
          currentSetTracks
        }
        candidateTracks={
          playlistTracks
        }
        onClose={() =>
          setIsSetAnalysisOpen(
            false,
          )
        }
        onReplaceTrack={
          handleReplaceCurrentSetTrack
        }
      />

      <SaveCurrentSetModal
        isOpen={
          isSaveCurrentSetOpen
        }
        trackCount={
          currentSet.items.length
        }
        defaultName={
          `${playlist.name} Set`
        }
        onClose={() =>
          setIsSaveCurrentSetOpen(
            false,
          )
        }
        onSave={
          handleSaveCurrentSetAsPlaylist
        }
      />

      {contextMenu && (
        <TrackContextMenu
          track={
            contextMenu.track
          }
          x={contextMenu.x}
          y={contextMenu.y}
          isInCurrentSet={
            currentSet.items.some(
              (item) =>
                item.trackId ===
                contextMenu.track.id,
            )
          }
          onEdit={() => {
            handleOpenTrackDetails(
              contextMenu.track.id,
            );

            setContextMenu(null);
          }}
          onMatch={() => {
            setDetailsTrackId(null);
            setIsCurrentSetOpen(false);
            setIsSetlistGeneratorOpen(false);
            setMatchTrackId(
              contextMenu.track.id,
            );

            setContextMenu(null);
          }}
          onAddToCurrentSet={() => {
            handleAddTrackToCurrentSet(
              contextMenu.track.id,
            );

            setContextMenu(null);
          }}
          onRemoveFromCurrentSet={() => {
            handleRemoveTrackFromCurrentSet(
              contextMenu.track.id,
            );

            setContextMenu(null);
          }}
          onRemove={() =>
            handleRemoveTrack(
              contextMenu.track.id,
            )
          }
          onClose={() =>
            setContextMenu(null)
          }
        />
      )}

      <CopyMoveTracksModal
        isOpen={
          transferMode !== null
        }
        mode={
          transferMode ?? "copy"
        }
        selectedCount={
          selectedTrackIds.length
        }
        currentPlaylistId={
          playlist.id
        }
        playlists={playlists}
        onClose={() =>
          setTransferMode(null)
        }
        onConfirm={
          handleTransferTracks
        }
      />
    </>
  );
}
