import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getCategoryTrackIds, getPlaylistCategories } from "../data/playlistCategories";
import { loadTracks } from "../storage/trackStorage";
import { loadPlaylists } from "../utils/playlistStorage";

const pageSize = 50;

function searchKey(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export default function PlaylistCategoryPage() {
  const { categoryId } = useParams();
  const [playlists] = useState(loadPlaylists);
  const [tracks] = useState(loadTracks);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const category = useMemo(
    () => getPlaylistCategories(playlists).find(({ id }) => id === categoryId),
    [playlists, categoryId],
  );
  const categoryTracks = useMemo(() => {
    if (!category) return [];
    const ids = new Set(getCategoryTrackIds(category.playlists));
    return tracks.filter(({ id }) => ids.has(id)).sort((a, b) =>
      (b.spotifyPopularity ?? -1) - (a.spotifyPopularity ?? -1) ||
      a.title.localeCompare(b.title) || a.artist.localeCompare(b.artist)
    );
  }, [category, tracks]);
  const matching = useMemo(() => {
    const terms = searchKey(search.trim()).split(/\s+/);
    return categoryTracks.filter(({ title, artist }) => {
      const text = searchKey(title + " " + artist);
      return terms.every((term) => text.includes(term));
    });
  }, [categoryTracks, search]);

  return (
    <section className="page playlists-page">
      <Link className="back-link" to="/playlists">Back to playlists</Link>
      {category ? <>
        <header className="page-header"><h1>{category.name}</h1></header>
        <nav className="playlist-category__links" aria-label="Subplaylists">
          {category.playlists.map((playlist) => (
            <Link key={playlist.id} to={"/playlists/" + encodeURIComponent(playlist.id)}>{playlist.name}</Link>
          ))}
        </nav>
        <div className="playlists-toolbar">
          <div className="playlists-search">
            <input type="search" placeholder="Search title or artist..." aria-label="Search title or artist"
              value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} />
          </div>
          <span className="playlists-count">{matching.length} tracks</span>
        </div>
        <ul className="playlists-list playlist-category__tracks">
          {matching.slice(page * pageSize, (page + 1) * pageSize).map((track) => (
            <li key={track.id}><strong>{track.title}</strong><span>{track.artist}</span></li>
          ))}
          {matching.length === 0 && <li>No tracks found.</li>}
        </ul>
        {matching.length > pageSize && (
          <nav className="playlist-category__links" aria-label="Track pages">
            <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
            <span>{page + 1} / {Math.ceil(matching.length / pageSize)}</span>
            <button type="button" disabled={(page + 1) * pageSize >= matching.length} onClick={() => setPage(page + 1)}>Next</button>
          </nav>
        )}
      </> : <h1>Category not found</h1>}
    </section>
  );
}
