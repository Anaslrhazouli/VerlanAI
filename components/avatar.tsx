export function Avatar({
  name,
  src,
  size = 40,
}: {
  name: string;
  src: string | null;
  size?: number;
}) {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => Array.from(part)[0])
      .join("")
      .toUpperCase() || "V";
  return src ? (
    // Photo publique hébergée dans profilepic, déjà redimensionnée côté serveur.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      className="shrink-0 border border-line object-cover"
      style={{ width: size, height: size }}
      referrerPolicy="no-referrer"
    />
  ) : (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center border border-line bg-surface-2 font-mono text-sm text-ink"
      style={{ width: size, height: size }}
    >
      {initials}
    </span>
  );
}
