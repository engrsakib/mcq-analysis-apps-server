import { envConfig } from "@/config/index";

export function clampMaxParticipants(value: number): number {
  const max = envConfig.studyRoom.max_capacity;
  return Math.min(Math.max(1, Math.floor(value)), max);
}

export function sanitizeMessage(body: string): string {
  const withoutTags = body.replace(/<[^>]*>/g, "");
  return Array.from(withoutTags)
    .filter((character) => {
      const code = character.charCodeAt(0);
      return !(
        (code >= 0 && code <= 8) ||
        code === 11 ||
        code === 12 ||
        (code >= 14 && code <= 31)
      );
    })
    .join("")
    .trim();
}
