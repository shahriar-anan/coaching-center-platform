"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useErrorText } from "@/components/lms/shared/lms-common";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { TextInput } from "@/components/ui/text-input";

/**
 * "New category" inside a form, so the person does not have to leave the form to make one. It shows as a text button under the
 * picker; pressed, it opens an English name, a Bangla name and an Add button. `onCreate` saves the new item and selects it in the
 * picker; if it throws, the reason shows here and the form stays open. Used by the blog and the materials editors.
 */
export function InlineCreate({
  trigger,
  nameEnLabel,
  nameBnLabel,
  bnRequired,
  addLabel,
  cancelLabel,
  onCreate,
}: {
  trigger: string;
  nameEnLabel: string;
  nameBnLabel: string;
  bnRequired: boolean;
  addLabel: string;
  cancelLabel: string;
  onCreate: (nameEn: string, nameBn: string) => Promise<void>;
}) {
  const errorText = useErrorText();
  const [open, setOpen] = useState(false);
  const [nameEn, setNameEn] = useState("");
  const [nameBn, setNameBn] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function close() {
    setOpen(false);
    setNameEn("");
    setNameBn("");
    setError(null);
  }

  async function add() {
    setBusy(true);
    setError(null);
    try {
      await onCreate(nameEn.trim(), nameBn.trim());
      close();
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <div>
        <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
          <Plus aria-hidden="true" className="size-4" />
          {trigger}
        </Button>
      </div>
    );
  }
  const ready = nameEn.trim() !== "" && (!bnRequired || nameBn.trim() !== "");
  return (
    // A nested form is not allowed inside the editor's form area, so this is a group, and Enter adds.
    <div
      role="group"
      aria-label={trigger}
      className="grid gap-3 rounded-card border border-border bg-bg p-4"
      onKeyDown={(event) => {
        if (event.key === "Enter" && !(event.target instanceof HTMLTextAreaElement)) {
          event.preventDefault();
          if (ready && !busy) void add();
        }
      }}
    >
      <Field label={nameEnLabel} required>
        <TextInput value={nameEn} onChange={(event) => setNameEn(event.target.value)} maxLength={80} autoFocus />
      </Field>
      <Field label={nameBnLabel} required={bnRequired}>
        <TextInput value={nameBn} onChange={(event) => setNameBn(event.target.value)} maxLength={80} />
      </Field>
      {error ? (
        <p role="alert" className="text-meta text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void add()} loading={busy} disabled={!ready}>
          {addLabel}
        </Button>
        <Button variant="ghost" onClick={close} disabled={busy}>
          {cancelLabel}
        </Button>
      </div>
    </div>
  );
}
