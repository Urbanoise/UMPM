import { useCallback, useEffect, useRef, useState } from "react";
import type { MeetingNote } from "./meeting";

const SAVE_AFTER_MS = 1000;
type Draft = { text: string; saved: string; busy: boolean };
export type NoteState = "saved" | "saving" | "failed";

/**
 * The notes of the meeting on `monday` and the ones before it. Typing saves itself.
 * If a colleague saved the same note meanwhile, theirs is put above this one's rather
 * than either being lost.
 */
export function useMeetingNotes(monday: string) {
  const [loaded, setLoaded] = useState<boolean | null>(null); // null while loading
  const [previous, setPrevious] = useState<Map<number, MeetingNote>>(new Map());
  const [texts, setTexts] = useState<Record<number, string>>({});
  const [states, setStates] = useState<Record<number, NoteState>>({});
  const drafts = useRef(new Map<number, Draft>());
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    let cancelled = false;
    fetch("/api/meeting-notes")
      .then((res) => {
        if (!res.ok) throw new Error(res.statusText);
        return res.json() as Promise<MeetingNote[]>;
      })
      .then((notes) => {
        if (cancelled) return;
        const before = new Map<number, MeetingNote>();
        const now: Record<number, string> = {};
        for (const note of notes) {
          if (note.week === monday) {
            now[note.project_id] = note.text;
            drafts.current.set(note.project_id, {
              text: note.text,
              saved: note.text,
              busy: false,
            });
          } else if (
            note.week < monday &&
            note.week > (before.get(note.project_id)?.week ?? "")
          )
            before.set(note.project_id, note);
        }
        setPrevious(before);
        setTexts(now);
        setLoaded(true);
      })
      .catch(() => !cancelled && setLoaded(false));
    return () => {
      cancelled = true;
    };
  }, [monday]);

  const save = useCallback(
    async (id: number) => {
      clearTimeout(timers.current.get(id));
      timers.current.delete(id);
      const draft = drafts.current.get(id);
      if (!draft || draft.busy) return; // the running save picks up later typing
      draft.busy = true;
      try {
        while (draft.text.trim() !== draft.saved) {
          setStates((cur) => ({ ...cur, [id]: "saving" }));
          const sent = draft.text.trim();
          const res = await fetch("/api/meeting-notes", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              project_id: id,
              week: monday,
              text: sent,
              base: draft.saved,
            }),
            keepalive: true, // so that closing the page doesn't cancel it
          });
          if (res.status === 409) {
            const { current } = (await res.json()) as { current: MeetingNote };
            draft.saved = current.text;
            draft.text = `${current.text}\n${draft.text}`;
            const merged = draft.text;
            setTexts((cur) => ({ ...cur, [id]: merged }));
          } else if (res.ok) draft.saved = sent;
          else throw new Error(res.statusText);
        }
        setStates((cur) => ({ ...cur, [id]: "saved" }));
      } catch {
        setStates((cur) => ({ ...cur, [id]: "failed" }));
      } finally {
        draft.busy = false;
      }
    },
    [monday]
  );

  const write = useCallback(
    (id: number, text: string) => {
      const draft = drafts.current.get(id);
      if (draft) draft.text = text;
      else drafts.current.set(id, { text, saved: "", busy: false });
      setTexts((cur) => ({ ...cur, [id]: text }));
      clearTimeout(timers.current.get(id));
      timers.current.set(id, setTimeout(() => save(id), SAVE_AFTER_MS));
    },
    [save]
  );

  // Leaving the meeting or the page saves what was typed in the last second.
  useEffect(() => {
    const waiting = timers.current;
    const flush = () => [...waiting.keys()].forEach((id) => save(id));
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [save]);

  return { loaded, previous, texts, states, write, save };
}
