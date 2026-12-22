import Image from "next/image";

export function BrandLogo({ className, onLight = false }: { className: string; onLight?: boolean }) {
  return (
    <Image
      src={onLight ? "/brand/ChapTech-Horizontal.svg" : "/brand/ChapTech-Horizontal-DarkBG.svg"}
      unoptimized
      alt="ChapTech"
      width={1696}
      height={440}
      priority
      className={className}
    />
  );
}
