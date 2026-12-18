import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';

export function applyServerFieldErrors<T extends FieldValues>(
  setError: UseFormSetError<T>,
  fieldErrors?: Record<string, string>,
): void {
  if (!fieldErrors) return;
  Object.entries(fieldErrors).forEach(([field, message]) => {
    setError(field as Path<T>, { type: 'server', message });
  });
}

export function nullableString(value?: string | null): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}
