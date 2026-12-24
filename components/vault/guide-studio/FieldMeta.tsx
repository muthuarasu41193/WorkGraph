import { Label } from "@/components/ui/label";

export function Need({ required }: { required?: boolean }) {
  return <span className="font-normal text-muted-foreground"> ({required ? "required" : "optional"})</span>;
}

export function FieldLabel(props: { htmlFor: string; required?: boolean; children: string }) {
  return (
    <Label htmlFor={props.htmlFor}>
      {/* One span, so the label's flex gap does not split the words from the note. */}
      <span>
        {props.children}
        <Need required={props.required} />
      </span>
    </Label>
  );
}

/** Sits under its field. Give the field `aria-describedby={`${id}-problem`}`. */
export function FieldProblem({ id, message }: { id: string; message?: string | null }) {
  return message ? (
    <p id={`${id}-problem`} className="text-xs text-caution">
      {message}
    </p>
  ) : null;
}

export function invalidProps(id: string, message?: string | null) {
  return message ? { "aria-invalid": true, "aria-describedby": `${id}-problem` } : {};
}
