// Foundation stub marker. Every page group replaces its stub; nothing should ship with this.

export function Placeholder({ name }: { name: string }) {
  return (
    <div className="rounded-card border border-dashed border-line bg-paper p-8 text-loam-2">
      <p className="font-display text-xl font-semibold text-loam">{name}</p>
      <p className="mt-1">This part is being built.</p>
    </div>
  );
}
