import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

type TextFieldProps = React.ComponentProps<'input'> & {
  id: string
  label: string
  error?: string
  hint?: string
}

/** Label + input + hint/error, wired up for screen readers via aria-describedby. */
export function TextField({ id, label, error, hint, ...inputProps }: TextFieldProps) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className="h-10 sm:h-9"
        {...inputProps}
      />
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
