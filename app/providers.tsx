"use client";

import { SoundProvider } from "./components/SoundProvider";

export function Providers({ children }: { children: React.ReactNode }) {
  return <SoundProvider>{children}</SoundProvider>;
}
