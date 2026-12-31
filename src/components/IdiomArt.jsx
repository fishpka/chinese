const illustrated = new Set(import.meta.env.IDIOM_ART_TERMS);

export default function IdiomArt({ term, detail = false, className = '' }) {
  if (!illustrated.has(term)) return null;

  const src = `${import.meta.env.BASE_URL}idiom-art/${detail ? '' : 'thumb/'}${encodeURIComponent(term)}.webp`;
  return (
    <img
      key={src}
      src={src}
      alt=""
      width={detail ? 960 : 384}
      height={detail ? 960 : 384}
      loading={detail ? 'eager' : 'lazy'}
      decoding="async"
      className={`aspect-square rounded-xl object-contain ${className}`}
      onError={(event) => { event.currentTarget.hidden = true; }}
    />
  );
}
