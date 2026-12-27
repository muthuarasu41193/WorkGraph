"use client";

import { useState } from "react";

import { FieldLabel } from "@/components/vault/guide-studio/FieldMeta";
import { Input } from "@/components/ui/input";
import { MAX_TAGS, ROUND_LABEL_MAX } from "@/lib/vault/rounds";

const parse = (value: string) =>
  value
    .split(/[,|\n]/)
    .map((item) => item.trim().slice(0, ROUND_LABEL_MAX))
    .filter(Boolean)
    .slice(0, MAX_TAGS);

/** A comma separated list. The typed text is kept, so a comma can be typed. */
export function TagsField(props: {
  id: string;
  label: string;
  value: string[] | undefined;
  placeholder: string;
  onChange: (value: string[]) => void;
}) {
  const [text, setText] = useState(() => (props.value ?? []).join(", "));
  return (
    <div className="space-y-1.5">
      <FieldLabel htmlFor={props.id}>{props.label}</FieldLabel>
      <Input
        id={props.id}
        value={text}
        placeholder={props.placeholder}
        onChange={(e) => {
          setText(e.target.value);
          props.onChange(parse(e.target.value));
        }}
        // Shows what was kept once the list is over its limits.
        onBlur={() => setText(parse(text).join(", "))}
      />
      <p className="text-xs text-muted-foreground">Up to {MAX_TAGS}, separated by commas.</p>
    </div>
  );
}
