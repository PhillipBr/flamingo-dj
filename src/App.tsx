import { lazy } from "react";
import {
  Route,
  Routes,
} from "react-router-dom";

import AppLayout from "./components/layout/AppLayout";

import DashboardPage from "./pages/DashboardPage";
const LivePage = lazy(() => import("./pages/LivePage"));
const PlaylistDetailPage = lazy(() => import("./pages/PlaylistDetailPage"));
const PlaylistCategoryPage = lazy(() => import("./pages/PlaylistCategoryPage"));
const PlaylistsPage = lazy(() => import("./pages/PlaylistsPage"));
const TracksPage = lazy(() => import("./pages/TracksPage"));

export default function App() {
  return (
    <Routes>
      <Route
        element={
          <AppLayout />
        }
      >
        <Route
          index
          element={
            <DashboardPage />
          }
        />

   

        <Route
          path="playlists"
          element={
            <PlaylistsPage />
          }
        />

        <Route path="playlists/category/:categoryId" element={<PlaylistCategoryPage />} />

        <Route
          path="playlists/:playlistId"
          element={
            <PlaylistDetailPage />
          }
        />

        <Route
          path="tracks"
          element={
            <TracksPage />
          }
        />

        <Route
          path="live"
          element={
            <LivePage />
          }
        />
      </Route>
    </Routes>
  );
}