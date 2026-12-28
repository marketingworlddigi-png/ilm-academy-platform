"use client";

import type { ComponentProps } from "react";

/**
 * A submit button that asks first. Deleting is permanent and nothing keeps a copy, so one stray click must not be enough:
 * if the person cancels the browser's question, the click is cancelled and the form is never sent.
 */
export function ConfirmSubmit({ message, onClick, children, ...rest }: Omit<ComponentProps<"button">, "type"> & { message: string }) {
  return (
    <button
      {...rest}
      type="submit"
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
        onClick?.(e);
      }}
    >
      {children}
    </button>
  );
}
