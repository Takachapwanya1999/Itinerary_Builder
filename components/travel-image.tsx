"use client";
import Image from "next/image";
import { useState } from "react";

export function TravelImage({
  src,
  alt,
  className,
  priority = false,
}: {
  src: string;
  alt: string;
  className: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState("");
  const source = src === failed || !src ? "/great-zimbabwe.png" : src;
  const optimize =
    source.startsWith("/") || source.startsWith("https://images.unsplash.com/");
  return (
    <Image
      width={1200}
      height={800}
      src={source}
      alt={alt}
      className={className}
      priority={priority}
      sizes={priority ? "100vw" : "(max-width: 768px) 100vw, 33vw"}
      unoptimized={!optimize}
      onError={() => setFailed(src)}
    />
  );
}
