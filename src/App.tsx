import React, { useEffect, useState } from 'react';
import { HomePage } from './pages/HomePage';
import { AdminPage } from './pages/AdminPage';
import { GameRoomPage } from './pages/GameRoomPage';
import { TableBoardPage } from './pages/TableBoardPage';

type RouteState =
  | { view: 'HOME' }
  | { view: 'ADMIN' }
  | { view: 'PLAY'; roomCode: string }
  | { view: 'BOARD'; roomCode: string };

function parseHashRoute(): RouteState {
  const hash = window.location.hash;
  if (hash === '#/admin') return { view: 'ADMIN' };

  const playMatch = hash.match(/^#\/play\/([0-9]{6})$/);
  if (playMatch) return { view: 'PLAY', roomCode: playMatch[1] };

  const boardMatch = hash.match(/^#\/board\/([0-9]{6})$/);
  if (boardMatch) return { view: 'BOARD', roomCode: boardMatch[1] };

  return { view: 'HOME' };
}

export const App: React.FC = () => {
  const [route, setRoute] = useState<RouteState>(() => parseHashRoute());

  useEffect(() => {
    const onHashChange = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = (hash: string) => {
    window.location.hash = hash;
    setRoute(parseHashRoute());
  };

  if (route.view === 'ADMIN') {
    return (
      <AdminPage
        onExitHome={() => navigate('#/')}
        onJoinAsPlayer={(code) => navigate(`#/play/${code}`)}
      />
    );
  }

  if (route.view === 'BOARD') {
    return (
      <TableBoardPage
        roomCode={route.roomCode}
        onExitHome={() => navigate('#/')}
      />
    );
  }

  if (route.view === 'PLAY') {
    return (
      <GameRoomPage
        roomCode={route.roomCode}
        onExitHome={() => navigate('#/')}
      />
    );
  }

  return (
    <HomePage
      onJoinedRoom={(code) => navigate(`#/play/${code}`)}
      onOpenBoard={(code) => navigate(`#/board/${code}`)}
      onOpenAdmin={() => navigate('#/admin')}
    />
  );
};

export default App;
