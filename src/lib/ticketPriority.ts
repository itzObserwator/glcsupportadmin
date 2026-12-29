// Preserve existing stored values and deadline rules across both dashboards.
export const ticketPriorities = ["High", "Medium", "Low"] as const;

export function storedPriority(value: unknown) {
  if (value === "High" || value === "Urgent") return "Urgent";
  return value === "Low" ? "Low" : "Normal";
}

export function priorityLabel(value: unknown) {
  const stored = storedPriority(value);
  return stored === "Urgent" ? "High" : stored === "Normal" ? "Medium" : "Low";
}
