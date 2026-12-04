import type { Playlist } from "../types/playlist";

const categories = [
  { id: "reggaeton", name: "Reggaeton", playlists: ["reggaeton old school", "reggaeton 2010 2019", "reggaeton 2020 2024", "reggaeton 2025 2026", "reggaeton chile", "reggaeton colombiano"] },
  { id: "tropical", name: "Cumbia & Tropical", playlists: ["cumbia arg", "cumbia clasica chile", "cumbia tropical chile", "pachanga chile", "salsa", "bachata"] },
  { id: "pop", name: "Pop & Classics", playlists: ["80s", "90s", "pop 90 2000", "pop hits", "pop trends"] },
  { id: "hip-hop-rb", name: "Hip-Hop & R&B", playlists: ["r b 90 2000", "r b club", "rap r b 90s", "east coast hip hop", "west coast hip hop", "r b mixtape", "mixtape"] },
  { id: "dance", name: "Dance & Electronic", playlists: ["afro house", "latin house", "flamenco-house", "techno hard", "brazil funk"] },
  { id: "regional", name: "Regional", playlists: ["mexicano", "rancheras chile"] },
  { id: "special", name: "Special Collections", playlists: ["lgtb", "emaad dark academia dance"] },
];

export function getPlaylistCategories(playlists: Playlist[]) {
  const byId = new Map(playlists.map((playlist) => [playlist.id, playlist]));
  return categories.map((category) => ({
    id: category.id,
    name: category.name,
    playlists: category.playlists.flatMap((id) => {
      const playlist = byId.get(id);
      return playlist ? [playlist] : [];
    }),
  })).filter((category) => category.playlists.length > 0);
}

export function getCategoryTrackIds(playlists: Playlist[]) {
  return [...new Set(playlists.flatMap((playlist) => playlist.trackIds))];
}
