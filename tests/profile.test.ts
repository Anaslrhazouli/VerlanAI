import { expect, it } from "vitest";
import { fullNameSchema, avatarUrl } from "@/lib/profile";

it("accepte les noms internationaux et refuse un nom vide ou trop long", () => {
  expect(fullNameSchema.parse("  Léa Ben Ali  ")).toBe("Léa Ben Ali");
  expect(fullNameSchema.parse("李明")).toBe("李明");
  expect(fullNameSchema.safeParse(" ").success).toBe(false);
  expect(fullNameSchema.safeParse("a".repeat(81)).success).toBe(false);
  expect(
    avatarUrl({
      id: "user-1",
      avatar_path: "user-2/avatar.jpg",
      avatar_updated_at: null,
    }),
  ).toBeNull();
});
