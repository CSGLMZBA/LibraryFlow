import { useState } from "react";

import CatalogPage from "./pages/CatalogPage";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { AuthPage } from "./pages/AuthPage";
import { PublisherDashboardPage } from "./pages/PublisherDashboardPage";
import ModeratorDashboardPage from "./pages/ModeratorDashboardPage";
import { PublisherApplicationForm } from "./components/PublisherApplicationForm";
import { ReaderApplicationStatus } from "./components/ReaderApplicationStatus";
import { clearReaderApplicationCache } from "./services/reader-application-cache";
import { NotificationInbox } from "./components/NotificationInbox";
import MyFavoritesPage from "./pages/MyFavoritesPage";
import { useFavorites } from "./hooks/useFavorites";

type FavoritesNavigation = { readerUid: string; showList: boolean; bookId?: string };

function WorkspaceShell() {
  // Get authentication state.
  const { user, isAuthenticated, logout, authNotice } = useAuth();
  const readerUid = isAuthenticated && user?.role === "reader" ? user.id : null;
  const favorites = useFavorites(readerUid);
  const [favoritesNavigation, setFavoritesNavigation] = useState<FavoritesNavigation | null>(null);
  const readerFavorites = favoritesNavigation?.readerUid === readerUid ? favoritesNavigation : null;

  // Allow visitors to browse the catalog.
  const [showGuestCatalog, setShowGuestCatalog] = useState(false);

  // Switch between the catalog and publisher dashboard.
  const [showPublisherDashboard, setShowPublisherDashboard] =
    useState(false);
  const [catalogModeratorId, setCatalogModeratorId] = useState<string | null>(null);

  // Switch between the catalog and publisher application form (readers only).
  const [showPublisherApplication, setShowPublisherApplication] =
    useState(false);

  // Reader-only application status view.
  const [showReaderApplicationStatus, setShowReaderApplicationStatus] =
    useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">

      {/* Main header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4">

          <div>
            <h1 className="text-xl font-bold tracking-tight text-indigo-600">
              LibraryFlow
            </h1>

            <p className="text-xs text-slate-500">
              Sprint 2 — Book Sharing &amp; Discovery
            </p>
          </div>

          {/* Signed-in account information */}
          {isAuthenticated && user && (
            <div className="flex items-center gap-4">

              <div className="text-right text-sm">
                <p className="font-medium text-slate-900">
                  {user.displayName}
                </p>

                <p className="text-xs capitalize text-slate-500">
                  Role: {user.role}
                </p>
              </div>

              {/* Sign-out button */}
              <button
                type="button"
                onClick={() => {
                  setShowPublisherDashboard(false);
                  setCatalogModeratorId(null);
                  setShowPublisherApplication(false);
                  setShowReaderApplicationStatus(false);
                  setFavoritesNavigation(null);
                  if (readerUid) void favorites.endSession(readerUid);
                  void logout().finally(() => {
                    void clearReaderApplicationCache(user.id);
                  });
                }}
                className="rounded-lg border border-slate-300
                           bg-white px-3 py-1.5 text-sm
                           font-medium text-slate-700
                           hover:bg-slate-100"
              >
                Log out
              </button>

            </div>
          )}
        </div>
      </header>

      {/* Main content */}
      <main className="mx-auto max-w-6xl px-4 py-8">
        {authNotice && <p role="status" className="mb-4 text-sm">{authNotice}</p>}
        {favorites.cacheNotice && <p role="alert" className="mb-4 text-sm text-amber-800">{favorites.cacheNotice}</p>}

        {/* Case 1: unauthenticated user */}
        {!isAuthenticated || !user ? (

          showGuestCatalog ? (

            // Public catalog for visitors.
            <div>
              <button
                type="button"
                onClick={() => setShowGuestCatalog(false)}
                className="mb-6 text-sm font-medium text-indigo-600 hover:underline"
              >
                Back to sign in
              </button>

              <CatalogPage />
            </div>

          ) : (

            // Show the login screen first.
            <div>
              <AuthPage />

              <div className="mt-6 text-center">
                <button
                  type="button"
                  onClick={() => setShowGuestCatalog(true)}
                  className="text-sm font-medium text-indigo-600 hover:underline"
                >
                  Browse catalog without signing in
                </button>
              </div>
            </div>

          )

        ) : (

          /* Case 2: authenticated user */
          <div>
            {(import.meta as ImportMeta & {env?: {VITE_AUTH_MODE?: string}}).env?.VITE_AUTH_MODE === "cloud" && (
              <NotificationInbox key={`notifications-${user.id}`} userId={user.id} />
            )}
            {/* Reader-only navigation */}
            {readerUid && (
              <div className="mb-6 flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowPublisherApplication(false);
                    setShowReaderApplicationStatus(false);
                    const showList = !readerFavorites?.showList;
                    setFavoritesNavigation({ readerUid, showList });
                    if (showList) void favorites.refresh();
                  }}
                  className="rounded-lg border border-indigo-600 bg-white px-4 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                >
                  {readerFavorites?.showList ? "Back to catalog" : "My Favorites"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowPublisherApplication((previous) => !previous);
                    setShowReaderApplicationStatus(false);
                    setFavoritesNavigation(null);
                  }}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                >
                  {showPublisherApplication
                    ? "Back to catalog"
                    : "Apply as Publisher"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowReaderApplicationStatus((previous) => !previous);
                    setShowPublisherApplication(false);
                    setFavoritesNavigation(null);
                  }}
                  className="rounded-lg border border-indigo-600 bg-white px-4 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                >
                  {showReaderApplicationStatus
                    ? "Back to catalog"
                    : "My application status"}
                </button>
              </div>
            )}

            {/* Publisher-only tools */}
            {user.role === "publisher" && (
              <div className="mb-6 flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    setShowPublisherDashboard(
                      (previous) => !previous
                    )
                  }
                  className="rounded-lg bg-indigo-600
                             px-4 py-2 text-sm font-medium
                             text-white hover:bg-indigo-700"
                >
                  {showPublisherDashboard
                    ? "Back to catalog"
                    : "My publications"}
                </button>
              </div>
            )}

            {user.role === "moderator" && (
              <div className="mb-6 flex justify-end">
                <button
                  type="button"
                  onClick={() => setCatalogModeratorId(catalogModeratorId === user.id ? null : user.id)}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                >
                  {catalogModeratorId === user.id ? "Back to moderation" : "Browse catalog"}
                </button>
              </div>
            )}

            {/* Show moderator, publisher, reader application, or catalog workspace */}
            {user.role === "moderator" && catalogModeratorId !== user.id ? (
              <ModeratorDashboardPage moderator={user} />
            ) : user.role === "publisher" &&
            showPublisherDashboard ? (
              <PublisherDashboardPage publisher={user} />
            ) : readerUid && readerFavorites?.showList ? (
              <MyFavoritesPage
                key={`favorites-${readerUid}`}
                favorites={favorites}
                onOpenBook={(bookId) => setFavoritesNavigation({ readerUid, showList: false, bookId })}
              />
            ) : user.role === "reader" &&
            showReaderApplicationStatus ? (
              <ReaderApplicationStatus key={`application-${user.id}`} userId={user.id}/>
            ) : user.role === "reader" &&
            showPublisherApplication ? (
              <PublisherApplicationForm />
            ) : (
              // Main page after sign-in.
              <CatalogPage
                key={`catalog-${user.id}`}
                favorites={readerUid ? favorites : undefined}
                initialBookId={readerFavorites?.bookId}
              />
            )}

          </div>
        )}

      </main>
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <WorkspaceShell />
    </AuthProvider>
  );
}

export default App;
