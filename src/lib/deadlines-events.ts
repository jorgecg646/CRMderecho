export const DEADLINES_CHANGED_EVENT = "crm:deadlines-changed";

export function notifyDeadlinesChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(DEADLINES_CHANGED_EVENT));
  }
}
