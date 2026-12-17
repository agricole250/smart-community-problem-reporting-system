export function createdTimestamps() {
  const now = new Date();
  return { createdAt: now, updatedAt: now };
}

export function updatedTimestamp() {
  return { updatedAt: new Date() };
}
