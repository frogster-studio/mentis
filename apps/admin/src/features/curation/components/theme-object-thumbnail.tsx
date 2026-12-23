import Image from "next/image";

interface ThemeObjectThumbnailProps {
  imageUrl: string;
}

export const ThemeObjectThumbnail = ({ imageUrl }: ThemeObjectThumbnailProps) => {
  return (
    <span className="relative block aspect-square rounded-lg bg-zinc-50">
      <Image
        src={imageUrl}
        alt=""
        fill
        draggable={false}
        loading="lazy"
        unoptimized
        className="rounded-lg object-contain p-3"
      />
    </span>
  );
};
