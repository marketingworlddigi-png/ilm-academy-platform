"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./icons";

/**
 * A saved form that stays read-only until the person presses Edit.
 *
 * The fields are plain server-rendered markup passed in as children; this only owns the form element, the lock and the buttons.
 * While locked the fields are disabled (so nothing can be typed or submitted by accident), and Save is not even on the page.
 * Edit unlocks them and puts the cursor in the first one. Cancel, or a finished save, puts every field back to what is saved
 * and locks again.
 *
 * `action` is a server action. It is called with the form's data exactly as a normal form action would be.
 */
export function EditLock({ action, hidden, children, className = "space-y-3", editLabel = "Edit", saveLabel = "Save changes", cancelLabel = "Cancel", lockedHint = "These details are locked. Press Edit to change them.", editingHint = "Change what you need, then save." }: {
  action: (formData: FormData) => void | Promise<void>;
  /** Hidden inputs the action needs (ids, locale). Kept outside the locked area so they are always part of the form. */
  hidden?: ReactNode;
  children: ReactNode;
  className?: string;
  editLabel?: string; saveLabel?: string; cancelLabel?: string;
  lockedHint?: string; editingHint?: string;
}) {
  const [editing, setEditing] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  // Whenever the form goes back to locked (on mount, on Cancel, after a save) the fields show what is saved, not what was typed.
  useEffect(() => {
    if (!editing) form.current?.reset();
  }, [editing]);

  // Unlocking puts the cursor in the first field, so the person can start typing straight away.
  useEffect(() => {
    if (editing) form.current?.querySelector<HTMLElement>("fieldset input:not([type=hidden]), fieldset select, fieldset textarea")?.focus();
  }, [editing]);

  return (
    <form
      ref={form}
      className={className}
      action={async (data) => {
        // The data is already read by now; locking here means the form is locked again whether the save works or not.
        setEditing(false);
        await action(data);
      }}
    >
      {hidden}
      <fieldset
        disabled={!editing}
        className="m-0 min-w-0 space-y-3 border-0 p-0 [&:disabled_.field]:cursor-default [&:disabled_.field]:border-transparent [&:disabled_.field]:bg-paper-2 [&:disabled_.field]:text-ink [&:disabled_.field]:[-webkit-text-fill-color:currentColor] [&:disabled_.field]:opacity-100"
      >
        {children}
      </fieldset>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1">
        {editing ? (
          <>
            <button className="btn btn-primary" type="submit">{saveLabel}</button>
            <button className="btn btn-ghost" type="button" onClick={() => setEditing(false)}>{cancelLabel}</button>
            <p className="text-[0.78rem] text-ink-soft">{editingHint}</p>
          </>
        ) : (
          <>
            <button className="btn btn-ghost" type="button" onClick={() => setEditing(true)}>{editLabel}</button>
            <p className="inline-flex items-center gap-1.5 text-[0.78rem] text-ink-soft"><Icon name="lock" className="h-3.5 w-3.5" />{lockedHint}</p>
          </>
        )}
      </div>
    </form>
  );
}
