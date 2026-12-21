import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { setSocketId } from '../api/client';
import type { Note } from '../types/note';

interface LiveHandlers {
  onSaved: (note: Note) => void;
  onDeleted: (id: number) => void;
}

// listens for notes changed in this user's other tabs or devices.
// the backend checks the login cookie, so only the user's own changes arrive here
export function useLiveNotes(handlers: LiveHandlers): void {
  const latest = useRef(handlers);

  useEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    const socket = io({ withCredentials: true });
    // our own requests send this id, so the backend doesn't echo our changes back to us
    socket.on('connect', () => setSocketId(socket.id ?? null));
    socket.on('disconnect', () => setSocketId(null));
    socket.on('note:saved', (payload: { note: Note }) => latest.current.onSaved(payload.note));
    socket.on('note:deleted', (payload: { id: number }) => latest.current.onDeleted(payload.id));
    return () => {
      socket.close();
      setSocketId(null);
    };
  }, []);
}
