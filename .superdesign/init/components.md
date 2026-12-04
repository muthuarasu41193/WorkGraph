> Generated from GitHub `origin/main` (commit 8fcd9c9), not the local checkout.

# Shared UI primitives

Shadcn-style wrappers on `radix-ui`, Tailwind v4.

All files in `components/ui/`: AnimatedNumber.tsx, BackToTop.tsx, Logo.tsx, ScrollProgress.tsx, accordion.tsx, alert.tsx, avatar.tsx, badge.tsx, breadcrumb.tsx, button.tsx, card.tsx, checkbox.tsx, combobox.tsx, date-picker.tsx, dialog.tsx, drawer.tsx, dropdown-menu.tsx, icon-button.tsx, icon.tsx, input.tsx, label.tsx, multi-select.tsx, page-container.tsx, pagination.tsx, popover.tsx, progress.tsx, radio-group.tsx, scroll-area.tsx, section.tsx, select.tsx, separator.tsx, sheet.tsx, skeleton.tsx, slider.tsx, switch.tsx, table.tsx, tabs.tsx, text.tsx, textarea.tsx, toaster.tsx, tooltip.tsx

### `components/ui/button.tsx`

```tsx
import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Loader2 } from "lucide-react"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"
import { BUTTON_PRESS, FOCUS_RING } from "@/lib/focus-ring"
import { WG_ICON } from "@/lib/icon-styles"
import type { PreviewState } from "@/lib/primitive"

const buttonVariants = cva(
  cn(
    "group/button wg-touch-target relative inline-flex shrink-0 items-center justify-center rounded-[var(--radius-button)] border bg-clip-padding text-role-button whitespace-nowrap select-none",
    "transition-colors duration-base ease-exit",
    BUTTON_PRESS,
    FOCUS_RING,
    "disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100",
    "data-[preview=active]:scale-[0.98] data-[preview=focus]:ring-2 data-[preview=focus]:ring-accent data-[preview=focus]:ring-offset-2 data-[preview=focus]:ring-offset-surface",
    "aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20",
    WG_ICON.childInline,
  ),
  {
    variants: {
      variant: {
        default: cn(
          "border-transparent bg-brand text-accent-ink shadow-brand",
          "enabled:hover:bg-brand-700 enabled:hover:shadow-md data-[preview=hover]:bg-brand-700 data-[preview=hover]:shadow-md",
        ),
        secondary: cn(
          "border-border-default bg-surface text-fg-secondary shadow-none",
          "enabled:hover:border-border-strong enabled:hover:bg-surface-hover enabled:hover:shadow-sm data-[preview=hover]:border-border-strong data-[preview=hover]:bg-surface-hover",
          " dark:bg-transparent  ",
        ),
        outline:
          "border-border-default bg-surface text-fg-secondary shadow-none enabled:hover:border-border-strong enabled:hover:bg-surface-hover enabled:hover:shadow-sm data-[preview=hover]:border-border-strong data-[preview=hover]:bg-surface-hover aria-expanded:bg-surface-active aria-expanded:text-fg-secondary  dark:bg-transparent  ",
        ghost:
          "border-transparent bg-transparent text-fg-secondary enabled:hover:bg-surface-hover enabled:hover:shadow-xs data-[preview=hover]:bg-surface-hover aria-expanded:bg-surface-active  ",
        destructive:
          "border-transparent bg-destructive/10 text-destructive enabled:hover:bg-destructive/20 enabled:hover:shadow-sm data-[preview=hover]:bg-destructive/20",
        link: "border-transparent bg-transparent text-brand shadow-none enabled:hover:scale-100 enabled:active:scale-100 enabled:hover:underline underline-offset-4",
      },
      size: {
        default:
          "h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        premium: "h-auto gap-2 px-4 py-2.5 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-role-caption in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-role-button in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-9 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: "size-8 wg-touch-target",
        "icon-xs":
          "wg-touch-target size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "wg-touch-target size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "wg-touch-target size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

const Button = React.forwardRef<
  HTMLButtonElement,
  React.ComponentProps<"button"> &
    VariantProps<typeof buttonVariants> & {
      asChild?: boolean
      loading?: boolean
      preview?: PreviewState
    }
>(function Button(
  {
    className,
    variant = "default",
    size = "default",
    asChild = false,
    loading = false,
    preview,
    children,
    disabled,
    ...props
  },
  ref,
) {
  const Comp = asChild ? Slot.Root : "button"
  const showLoading = Boolean(loading || preview === "loading")
  const isDisabled = Boolean(disabled || showLoading || preview === "disabled")

  return (
    <Comp
      ref={ref}
      data-slot="button"
      data-variant={variant}
      data-size={size}
      data-preview={preview}
      data-loading={showLoading ? "true" : undefined}
      aria-busy={showLoading || undefined}
      aria-invalid={preview === "error" ? true : props["aria-invalid"]}
      disabled={asChild ? undefined : isDisabled}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {asChild ? (
        children
      ) : showLoading ? (
        <>
          <span className="invisible inline-flex items-center justify-center gap-[inherit]">
            {children}
          </span>
          <span className="absolute inset-0 inline-flex items-center justify-center" aria-hidden>
            <Loader2 className="size-4 animate-spin" />
          </span>
        </>
      ) : (
        children
      )}
    </Comp>
  )
})

export { Button, buttonVariants }

```

### `components/ui/icon-button.tsx`

```tsx
import * as React from "react"
import type { VariantProps } from "class-variance-authority"

import { Button, buttonVariants } from "@/components/ui/button"
import type { PreviewState } from "@/lib/primitive"

type IconButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    label: string
    loading?: boolean
    preview?: PreviewState
  }

/** Icon-only button. `label` is the accessible name. Colour classes in className are ignored. */
const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, size = "icon", children, ...props },
  ref,
) {
  return (
    <Button ref={ref} size={size} aria-label={label} {...props}>
      {children}
    </Button>
  )
})

export { IconButton }

```

### `components/ui/card.tsx`

```tsx
import * as React from "react";

import { cn } from "@/lib/utils";

const cardBase =
  "group/card flex flex-col gap-[var(--layout-stack-group)] overflow-hidden rounded-[var(--radius-card)] border border-hairline bg-surface-raised text-role-body text-ink shadow-none " +
  "p-[var(--layout-card-pad-mobile)] md:p-[var(--layout-card-pad)]";

function Card({
  className,
  size = "default",
  ...props
}: React.ComponentProps<"div"> & { size?: "default" | "sm" }) {
  return (
    <div
      data-slot="card"
      data-size={size}
      className={cn(
        cardBase,
        size === "sm" && "gap-[var(--layout-stack-tight)]",
        className,
      )}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "grid auto-rows-min items-start gap-[var(--layout-stack-tight)] has-data-[slot=card-action]:grid-cols-[1fr_auto]",
        className,
      )}
      {...props}
    />
  );
}

function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-title"
      className={cn("text-role-card-title text-ink", className)}
      {...props}
    />
  );
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-description"
      className={cn("text-role-caption text-ink-muted", className)}
      {...props}
    />
  );
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
        className,
      )}
      {...props}
    />
  );
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn("flex flex-col gap-[var(--layout-stack-tight)]", className)}
      {...props}
    />
  );
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        "flex items-center gap-[var(--space-2)] border-t border-hairline pt-[var(--space-4)]",
        className,
      )}
      {...props}
    />
  );
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
};

```

### `components/ui/input.tsx`

```tsx
import * as React from "react"

import { formFieldClasses } from "@/lib/form-field-styles"
import type { PreviewState } from "@/lib/primitive"
import { cn } from "@/lib/utils"

const Input = React.forwardRef<
  HTMLInputElement,
  React.ComponentProps<"input"> & { error?: boolean; loading?: boolean; preview?: PreviewState }
>(function Input({ className, type, error, loading, preview, disabled, readOnly, ...props }, ref) {
  return (
    <input
      ref={ref}
      type={type}
      data-slot="input"
      data-preview={preview}
      {...props}
      disabled={Boolean(disabled || preview === "disabled")}
      readOnly={Boolean(readOnly || preview === "readonly")}
      aria-invalid={error || preview === "error" ? true : props["aria-invalid"]}
      aria-busy={loading || preview === "loading" ? true : undefined}
      className={cn(
        formFieldClasses,
        "h-auto file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-role-body file:font-medium file:text-ink-muted",
        (error || preview === "error") && "border-danger bg-danger-wash",
        (loading || preview === "loading") && "cursor-progress opacity-70",
        (readOnly || preview === "readonly") && "border-dashed bg-surface-sunken",
        preview === "hover" && "border-ink-muted",
        preview === "focus" && "ring-2 ring-accent ring-offset-2 ring-offset-surface",
        className,
      )}
    />
  )
})

export { Input }

```

### `components/ui/textarea.tsx`

```tsx
import * as React from "react"

import { formFieldClasses } from "@/lib/form-field-styles"
import type { PreviewState } from "@/lib/primitive"
import { cn } from "@/lib/utils"

const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.ComponentProps<"textarea"> & { error?: boolean; loading?: boolean; preview?: PreviewState }
>(function Textarea({ className, error, loading, preview, disabled, readOnly, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      data-slot="textarea"
      data-preview={preview}
      {...props}
      disabled={Boolean(disabled || preview === "disabled")}
      readOnly={Boolean(readOnly || preview === "readonly")}
      aria-invalid={error || preview === "error" ? true : props["aria-invalid"]}
      aria-busy={loading || preview === "loading" ? true : undefined}
      className={cn(
        formFieldClasses,
        "field-sizing-content min-h-24 resize-y",
        (error || preview === "error") && "border-danger bg-danger-wash",
        (loading || preview === "loading") && "cursor-progress opacity-70",
        (readOnly || preview === "readonly") && "border-dashed bg-surface-sunken",
        className,
      )}
    />
  )
})

export { Textarea }

```

### `components/ui/select.tsx`

```tsx
"use client"

import * as React from "react"
import { Select as SelectPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"
import { WG_ICON } from "@/lib/icon-styles"
import { formCheckboxClasses, formSelectTriggerClasses } from "@/lib/form-field-styles"
import { ChevronDownIcon, CheckIcon, ChevronUpIcon } from "lucide-react"

function Select({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Root>) {
  return <SelectPrimitive.Root data-slot="select" {...props} />
}

function SelectGroup({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Group>) {
  return (
    <SelectPrimitive.Group
      data-slot="select-group"
      className={cn("scroll-my-1 p-1", className)}
      {...props}
    />
  )
}

function SelectValue({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Value>) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />
}

function SelectTrigger({
  className,
  size = "default",
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger> & {
  size?: "sm" | "default"
}) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      className={cn(
        formSelectTriggerClasses,
        "w-fit select-none data-[size=default]:h-auto data-[size=sm]:h-8 data-[size=sm]:px-3 data-[size=sm]:py-1.5 data-[size=sm]:text-role-caption",
        "*:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-1.5",
        WG_ICON.childInline,
        className
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <ChevronDownIcon className={cn(WG_ICON.inline, "pointer-events-none")} />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  )
}

function SelectContent({
  className,
  children,
  position = "item-aligned",
  align = "center",
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        data-slot="select-content"
        data-align-trigger={position === "item-aligned"}
        className={cn("relative z-modal max-h-(--radix-select-content-available-height) min-w-36 origin-(--radix-select-content-transform-origin) overflow-x-hidden overflow-y-auto rounded-lg border border-[var(--wg-border)] bg-surface text-[var(--wg-text-secondary)] shadow-lg duration-base data-[align-trigger=true]:animate-none data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 dark:bg-[var(--wg-bg)]", position ==="popper"&&"data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1", className )}
        position={position}
        align={align}
        {...props}
      >
        <SelectScrollUpButton />
        <SelectPrimitive.Viewport
          data-position={position}
          className={cn(
            "data-[position=popper]:h-(--radix-select-trigger-height) data-[position=popper]:w-full data-[position=popper]:min-w-(--radix-select-trigger-width)",
            position === "popper" && ""
          )}
        >
          {children}
        </SelectPrimitive.Viewport>
        <SelectScrollDownButton />
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  )
}

function SelectLabel({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Label>) {
  return (
    <SelectPrimitive.Label
      data-slot="select-label"
      className={cn("px-1.5 py-1 text-role-caption text-muted-foreground", className)}
      {...props}
    />
  )
}

function SelectItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "relative flex w-full cursor-default items-center gap-1.5 rounded-md py-2 pr-8 pl-2 text-role-body outline-hidden select-none transition-colors duration-base ease-standard focus:bg-[var(--wg-bg-secondary)] focus:text-[var(--wg-text-primary)] not-data-[variant=destructive]:focus:**:text-[var(--wg-text-primary)] data-disabled:pointer-events-none data-disabled:opacity-50 *:[span]:last:flex *:[span]:last:items-center *:[span]:last:gap-2",
        WG_ICON.childInline,
        className
      )}
      {...props}
    >
      <span className="pointer-events-none absolute right-2 flex size-4 items-center justify-center">
        <SelectPrimitive.ItemIndicator>
          <CheckIcon className={WG_ICON.inline} />
        </SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  )
}

function SelectSeparator({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Separator>) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={cn("pointer-events-none -mx-1 my-1 h-px bg-border", className)}
      {...props}
    />
  )
}

function SelectScrollUpButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollUpButton>) {
  return (
    <SelectPrimitive.ScrollUpButton
      data-slot="select-scroll-up-button"
      className={cn(
        "z-sticky flex cursor-default items-center justify-center bg-popover py-1",
        WG_ICON.childInline,
        className
      )}
      {...props}
    >
      <ChevronUpIcon
      />
    </SelectPrimitive.ScrollUpButton>
  )
}

function SelectScrollDownButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollDownButton>) {
  return (
    <SelectPrimitive.ScrollDownButton
      data-slot="select-scroll-down-button"
      className={cn(
        "z-sticky flex cursor-default items-center justify-center bg-popover py-1",
        WG_ICON.childInline,
        className
      )}
      {...props}
    >
      <ChevronDownIcon
      />
    </SelectPrimitive.ScrollDownButton>
  )
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
}

```

### `components/ui/badge.tsx`

```tsx
import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-[var(--radius-tag)] border border-transparent px-2 py-0.5 text-role-caption whitespace-nowrap transition-all focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
        secondary:
          "bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
        destructive:
          "bg-destructive/10 text-destructive focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:focus-visible:ring-destructive/40 [a]:hover:bg-destructive/20",
        outline:
          "border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
        ghost:
          "hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50",
        link: "text-primary underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }

```

### `components/ui/tabs.tsx`

```tsx
"use client"

import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Tabs as TabsPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"
import { WG_ICON } from "@/lib/icon-styles"

function Tabs({
  className,
  orientation = "horizontal",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      data-orientation={orientation}
      className={cn(
        "group/tabs flex gap-2 data-horizontal:flex-col",
        className
      )}
      {...props}
    />
  )
}

const tabsListVariants = cva(
  "group/tabs-list inline-flex w-fit items-center justify-center rounded-lg p-[3px] text-muted-foreground group-data-horizontal/tabs:h-8 group-data-vertical/tabs:h-fit group-data-vertical/tabs:flex-col data-[variant=line]:rounded-none",
  {
    variants: {
      variant: {
        default: "bg-muted",
        line: "gap-1 bg-transparent",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function TabsList({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> &
  VariantProps<typeof tabsListVariants>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    />
  )
}

function TabsTrigger({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "relative inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-1.5 py-0.5 text-role-body font-medium whitespace-nowrap text-foreground/60 transition-all group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 has-data-[icon=inline-end]:pr-1 has-data-[icon=inline-start]:pl-1 dark:text-muted-foreground dark:hover:text-foreground group-data-[variant=default]/tabs-list:data-active:shadow-sm group-data-[variant=line]/tabs-list:data-active:shadow-none",
        WG_ICON.childInline,
        "group-data-[variant=line]/tabs-list:bg-transparent group-data-[variant=line]/tabs-list:data-active:bg-transparent dark:group-data-[variant=line]/tabs-list:data-active:border-transparent dark:group-data-[variant=line]/tabs-list:data-active:bg-transparent",
        "data-active:bg-background data-active:text-foreground dark:data-active:border-input dark:data-active:bg-input/30 dark:data-active:text-foreground",
        "after:absolute after:bg-foreground after:opacity-0 after:transition-opacity group-data-horizontal/tabs:after:inset-x-0 group-data-horizontal/tabs:after:bottom-[-5px] group-data-horizontal/tabs:after:h-0.5 group-data-vertical/tabs:after:inset-y-0 group-data-vertical/tabs:after:-right-1 group-data-vertical/tabs:after:w-0.5 group-data-[variant=line]/tabs-list:data-active:after:opacity-100",
        className
      )}
      {...props}
    />
  )
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("flex-1 text-role-body outline-none", className)}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent, tabsListVariants }

```

### `components/ui/table.tsx`

```tsx
import * as React from "react"

import { lockClass, type PreviewState } from "@/lib/primitive"

type TableProps = React.ComponentProps<"table"> & {
  preview?: PreviewState
  error?: boolean
  loading?: boolean
  errorMessage?: string
}

const Table = React.forwardRef<HTMLTableElement, TableProps>(function Table(
  { className, preview, error, loading, errorMessage = "Could not load rows", ...props },
  ref,
) {
  return (
    <div className="w-full overflow-x-auto" data-preview={preview}>
      <table
        ref={ref}
        aria-busy={loading || preview === "loading" || undefined}
        aria-invalid={error || preview === "error" || undefined}
        className={lockClass(className, "w-full border-collapse text-left text-role-body-small")}
        {...props}
      />
      {error || preview === "error" ? <p className="mt-2 text-role-caption text-danger">{errorMessage}</p> : null}
    </div>
  )
})

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return <thead className={lockClass(className, "border-b border-hairline text-role-caption text-ink-subtle")} {...props} />
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return <tbody className={lockClass(className, "[&_tr:last-child]:border-0")} {...props} />
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      className={lockClass(
        className,
        "border-b border-hairline transition-colors duration-fast ease-standard hover:bg-surface-sunken data-[state=selected]:bg-accent-wash",
      )}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return <th className={lockClass(className, "h-11 px-3 text-left font-medium")} {...props} />
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return <td className={lockClass(className, "px-3 py-3 align-middle tabular-nums")} {...props} />
}

function TableCaption({ className, ...props }: React.ComponentProps<"caption">) {
  return <caption className={lockClass(className, "mb-2 text-left text-role-caption text-ink-muted")} {...props} />
}

function TableSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <Table loading>
      <TableBody>
        {Array.from({ length: rows }).map((_, index) => (
          <TableRow key={index}>
            <TableCell><span className="block h-3 w-24 rounded-control bg-surface-sunken" /></TableCell>
            <TableCell><span className="block h-3 w-16 rounded-control bg-surface-sunken" /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

export { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableCaption, TableSkeleton }

```

### `components/ui/dialog.tsx`

```tsx
"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"
import { XIcon } from "lucide-react"

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-modal bg-scrim/10 duration-slow supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean
}) {
  const dragStart = React.useRef<number | null>(null)

  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        className={cn(
          "fixed z-modal grid w-full gap-4 bg-popover p-4 text-role-body text-popover-foreground shadow-lg ring-1 ring-foreground/10 duration-slow outline-none",
          "inset-x-0 bottom-0 max-h-[85dvh] overflow-auto rounded-t-xl pb-[max(1rem,env(safe-area-inset-bottom))]",
          "data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
          "md:inset-x-auto md:top-1/2 md:bottom-auto md:left-1/2 md:max-h-none md:w-full md:max-w-sm md:-translate-x-1/2 md:-translate-y-1/2 md:overflow-visible md:rounded-xl md:pb-4",
          "md:data-open:zoom-in-95 md:data-closed:zoom-out-95",
          className
        )}
        {...props}
        onPointerDown={(event) => {
          props.onPointerDown?.(event)
          if (!window.matchMedia("(max-width: 767px)").matches) return
          dragStart.current = event.clientY
        }}
        onPointerUp={(event) => {
          props.onPointerUp?.(event)
          const start = dragStart.current
          dragStart.current = null
          if (start == null || event.clientY - start < 72) return
          const close = event.currentTarget.querySelector("[data-slot=dialog-close]")
          if (close instanceof HTMLElement) close.click()
        }}
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-hairline md:hidden" aria-hidden />
        {children}
        <DialogPrimitive.Close data-slot="dialog-close" asChild>
          <Button
            variant="ghost"
            className={cn("absolute top-2 right-2 min-h-11 min-w-11", !showCloseButton && "sr-only")}
            size="icon-sm"
          >
            <Icon icon={XIcon} />
            <span className="sr-only">Close</span>
          </Button>
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "-mx-4 -mb-4 flex flex-col-reverse gap-2 rounded-b-xl border-t bg-muted/50 p-4 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close asChild>
          <Button variant="outline">Close</Button>
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "text-role-card-title",
        className
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-role-body text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}

```

### `components/ui/sheet.tsx`

```tsx
"use client"

import * as React from "react"
import { Dialog as SheetPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { XIcon } from "lucide-react"

function Sheet({ ...props }: React.ComponentProps<typeof SheetPrimitive.Root>) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />
}

function SheetTrigger({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

function SheetClose({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Close>) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />
}

function SheetPortal({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Portal>) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />
}

function SheetOverlay({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Overlay>) {
  return (
    <SheetPrimitive.Overlay
      data-slot="sheet-overlay"
      className={cn(
        "fixed inset-0 z-modal bg-scrim/40 duration-base supports-backdrop-filter:backdrop-blur-[2px] data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      {...props}
    />
  )
}

function SheetContent({
  className,
  children,
  side = "right",
  showCloseButton = true,
  overlayClassName,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & {
  side?: "top" | "right" | "bottom" | "left"
  showCloseButton?: boolean
  overlayClassName?: string
}) {
  return (
    <SheetPortal>
      <SheetOverlay className={overlayClassName} />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        data-side={side}
        className={cn(
          "fixed z-modal flex flex-col gap-4 bg-popover bg-clip-padding text-role-body text-popover-foreground shadow-lg transition duration-base ease-standard data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto data-[side=bottom]:border-t data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:border-r data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:border-l data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:border-b data-[side=left]:sm:max-w-sm data-[side=right]:sm:max-w-sm data-open:animate-in data-open:fade-in-0 data-[side=bottom]:data-open:slide-in-from-bottom-10 data-[side=left]:data-open:slide-in-from-left-10 data-[side=right]:data-open:slide-in-from-right-10 data-[side=top]:data-open:slide-in-from-top-10 data-closed:animate-out data-closed:fade-out-0 data-[side=bottom]:data-closed:slide-out-to-bottom-10 data-[side=left]:data-closed:slide-out-to-left-10 data-[side=right]:data-closed:slide-out-to-right-10 data-[side=top]:data-closed:slide-out-to-top-10",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <SheetPrimitive.Close data-slot="sheet-close" asChild>
            <Button
              variant="ghost"
              className="absolute top-3 right-3"
              size="icon-sm"
            >
              <XIcon
              />
              <span className="sr-only">Close</span>
            </Button>
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Content>
    </SheetPortal>
  )
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-0.5 p-4", className)}
      {...props}
    />
  )
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex flex-col gap-2 p-4", className)}
      {...props}
    />
  )
}

function SheetTitle({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn(
        "text-role-card-title text-foreground",
        className
      )}
      {...props}
    />
  )
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-role-body text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
}

```

### `components/ui/skeleton.tsx`

```tsx
import { cn } from "@/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("wg-skeleton-shimmer rounded-md", className)}
      {...props}
    />
  )
}

function ListSkeleton({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("space-y-3", className)} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-24 w-full rounded-xl" />
      ))}
    </div>
  )
}

export { Skeleton, ListSkeleton }

```

### `components/ui/page-container.tsx`

```tsx
import * as React from "react";
import { cn } from "@/lib/utils";

type PageContainerProps = React.ComponentProps<"div"> & {
  /** Vertical rhythm between page sections (default 32px). */
  gap?: "section" | "none";
};

/**
 * Centered page content shell: max-width 1120px, horizontal pad 32px (16px mobile).
 */
export function PageContainer({
  className,
  gap = "section",
  ...props
}: PageContainerProps) {
  return (
    <div
      data-slot="page-container"
      className={cn(
        "mx-auto w-full min-w-0",
        "max-w-[var(--layout-page-max)]",
        "px-[var(--layout-page-pad-mobile)] md:px-[var(--layout-page-pad)]",
        gap === "section" && "flex flex-col gap-[var(--layout-section-gap)]",
        className,
      )}
      {...props}
    />
  );
}

```

### `components/ui/section.tsx`

```tsx
import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

type SectionProps = React.ComponentProps<"section"> & {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Optional text link shown opposite the title. */
  action?: { href: string; label: string };
  /** Accessible heading id when provided. */
  titleId?: string;
  /** Extra node beside the title (badges, live pills). */
  titleAddon?: React.ReactNode;
};

/**
 * Page section: title row + optional action, then content.
 * Title-to-content gap is 12px (--layout-section-title-gap).
 */
export function Section({
  title,
  description,
  action,
  titleId,
  titleAddon,
  className,
  children,
  ...props
}: SectionProps) {
  return (
    <section
      data-slot="section"
      aria-labelledby={titleId}
      className={cn("flex flex-col gap-[var(--layout-section-title-gap)]", className)}
      {...props}
    >
      <div className="flex flex-wrap items-end justify-between gap-[var(--space-3)]">
        <div className="min-w-0 flex flex-col gap-[var(--layout-stack-tight)]">
          <div className="flex flex-wrap items-center gap-[var(--space-2)]">
            <h2 id={titleId} className="text-role-subheading text-ink">
              {title}
            </h2>
            {titleAddon}
          </div>
          {description ? (
            <p className="text-role-caption text-ink-muted">{description}</p>
          ) : null}
        </div>
        {action ? (
          <Link
            href={action.href}
            className="text-role-button shrink-0 text-accent transition-colors hover:underline underline-offset-4"
          >
            {action.label}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

```

### `components/ui/text.tsx`

```tsx
import * as React from "react";
import { cn } from "@/lib/utils";

export const TEXT_ROLES = [
  "display",
  "title",
  "heading",
  "h1",
  "h2",
  "subheading",
  "card-title",
  "body",
  "body-lg",
  "body-small",
  "caption",
  "button",
  "code",
] as const;

export type TextRole = (typeof TEXT_ROLES)[number];

const DEFAULT_TAG: Record<TextRole, keyof React.JSX.IntrinsicElements> = {
  display: "h1",
  title: "h1",
  heading: "h1",
  h1: "h1",
  h2: "h2",
  subheading: "h2",
  "card-title": "h3",
  body: "p",
  "body-lg": "p",
  "body-small": "p",
  caption: "p",
  button: "span",
  code: "code",
};

/** Roles that share a class with another canonical role. */
const ROLE_CLASS: Record<TextRole, string> = {
  display: "text-role-display",
  title: "text-role-title",
  heading: "text-role-title",
  h1: "text-role-title",
  h2: "text-role-subheading",
  subheading: "text-role-subheading",
  "card-title": "text-role-card-title",
  body: "text-role-body",
  "body-lg": "text-role-body-lg",
  "body-small": "text-role-body",
  caption: "text-role-caption",
  button: "text-role-button",
  code: "text-role-code",
};

function withoutFontSize(className?: string) {
  if (!className) return className;
  return className
    .replace(/\btext-(?:xs|sm|base|md|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl|8xl|9xl)\b/g, "")
    .replace(/\btext-\[[^\]]+\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export const Text = React.forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement> & {
  role: TextRole;
  as?: keyof React.JSX.IntrinsicElements;
}>(function Text({ role, as, className, ...props }, ref) {
  const Comp = (as ?? DEFAULT_TAG[role]) as React.ElementType;
  return (
    <Comp
      ref={ref}
      className={cn(ROLE_CLASS[role], withoutFontSize(className))}
      {...props}
    />
  );
});

```

