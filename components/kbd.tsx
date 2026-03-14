interface KbdProps {
  keys: string[];
}

export function Kbd({ keys }: KbdProps) {
  return (
    <span className="ml-1 inline-flex items-center gap-0.5 opacity-60">
      {keys.map((key, i) => (
        <kbd
          key={i}
          className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-current/20 bg-current/5 px-1 font-sans text-[10px] font-medium leading-none"
        >
          {key}
        </kbd>
      ))}
    </span>
  );
}
