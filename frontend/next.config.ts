import type { NextConfig } from "next";
import { existsSync } from "node:fs";

const soundtrack = ["sketchbook.mp3", "sketchbook.wav"].find(file =>
  existsSync(`public/museen/${file}`)
);

const nextConfig: NextConfig = {
  devIndicators: false,
  env: { NEXT_PUBLIC_BOOK_MUSIC: soundtrack ? `/museen/${soundtrack}` : "" },
};

export default nextConfig;
