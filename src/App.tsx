// App shell: on launch, reload the last-opened tournament (lastOpenedId -> IndexedDB record) straight
// into the wizard; otherwise show the tournament picker. The picker/reload feed a StoreProvider keyed
// by tournament id so switching tournaments remounts fresh state.
//
// When signed in (Supabase session available), tournaments are stored in the cloud (issue #9). A
// CloudTournamentsProvider wraps the picker so the cloud list is available and saves are dual-written.

import { useEffect, useState, useSyncExternalStore } from "react";
import { getLastOpenedId, loadTournament, setLastOpenedId } from "./persistence/db.ts";
import { getLocale, subscribeLocale } from "./i18n/locale.ts";
import { StoreProvider } from "./ui/state/store.tsx";
import { CloudDirectoryProvider, useCloudDirectory } from "./ui/state/cloudDirectory.tsx";
import { CloudTournamentsProvider } from "./ui/state/cloudTournaments.tsx";
import { DirectoryProvider } from "./ui/state/directory.tsx";
import { Wizard } from "./ui/wizard/Wizard.tsx";
import { TournamentPicker } from "./ui/picker/TournamentPicker.tsx";
import { RefereeLibrary } from "./ui/picker/RefereeLibrary.tsx";
import type { Active } from "./ui/picker/TournamentPicker.tsx";
import { saveCloudTournament } from "./persistence/supabaseTournaments.ts";

function AppInner() {
  // Re-render the tree when the locale changes; t() reads the active locale at render time.
  useSyncExternalStore(subscribeLocale, getLocale);
  const { session, client } = useCloudDirectory();
  const [active, setActive] = useState<Active | null>(null);
  const [loading, setLoading] = useState(true);

  // Re-run when auth state changes so the picker refreshes.
  useEffect(() => {
    void (async () => {
      const id = await getLastOpenedId();
      if (id) {
        const rec = await loadTournament(id);
        if (rec) setActive({ id: rec.id, name: rec.name, tournament: rec.tournament, status: rec.status });
      }
      setLoading(false);
    })();
  }, []);

  const openActive = async (a: Active) => {
    await setLastOpenedId(a.id);
    setActive(a);
  };

  if (loading) return null;

  // Build a cloud save callback when signed in.
  const cloudSave =
    session && client
      ? async (rec: {
          id: string;
          name: string;
          tournament: import("./model/tournament.ts").Tournament;
          status: import("./persistence/db.ts").TournamentStatus;
          lastKnownUpdatedAt: string | null;
        }) => {
        const result = await saveCloudTournament(client, rec, session.user.id);
          return result;
        }
      : undefined;

  const storeInitial = active
    ? {
        ...active,
        ownerId: active.ownerId,
        cloudUpdatedAt: active.cloudUpdatedAt,
        readOnly: active.status === "archived",
        onCloudSave: cloudSave,
      }
    : null;

  return (
    <DirectoryProvider>
      {active && storeInitial ? (
        <StoreProvider key={active.id} initial={storeInitial}>
          <Wizard onExit={() => setActive(null)} />
        </StoreProvider>
      ) : (
        <>
          <TournamentPicker onOpen={openActive} />
          <RefereeLibrary />
        </>
      )}
    </DirectoryProvider>
  );
}

function App() {
  return (
    <CloudDirectoryProvider>
      <AppWithCloud />
    </CloudDirectoryProvider>
  );
}

function AppWithCloud() {
  const { session, client } = useCloudDirectory();

  if (session && client) {
    return (
      <CloudTournamentsProvider client={client} userId={session.user.id}>
        <AppInner />
      </CloudTournamentsProvider>
    );
  }

  return <AppInner />;
}

export default App;
